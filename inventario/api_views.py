import json
import logging
import os
import traceback
from decimal import Decimal

import requests
from django.http import JsonResponse
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import DetalleVenta, Producto, Venta
from .serializers import (
    DetalleVentaSerializer,
    ProductoSerializer,
    VentaSerializer,
)

logger = logging.getLogger(__name__)


def _redact_sensitive_values(value):
    for secret_name in ("GEMINI_API_KEY", "DATABASE_URL", "SECRET_KEY"):
        secret = os.environ.get(secret_name, "").strip()
        if secret:
            value = value.replace(secret, "[redacted]")
    return value


class ProductoViewSet(viewsets.ModelViewSet):
    queryset = Producto.objects.all()
    serializer_class = ProductoSerializer
    permission_classes = (IsAuthenticated,)


class VentaViewSet(viewsets.ModelViewSet):
    queryset = Venta.objects.prefetch_related("detalles__producto").all()
    serializer_class = VentaSerializer
    permission_classes = (IsAuthenticated,)


class DetalleVentaViewSet(viewsets.ModelViewSet):
    queryset = DetalleVenta.objects.select_related("venta", "producto").all()
    serializer_class = DetalleVentaSerializer
    permission_classes = (IsAuthenticated,)


class CurrentUserView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        return Response(
            {
                "is_staff": request.user.is_staff,
                "is_superuser": request.user.is_superuser,
            }
        )


class AnalisisInventarioView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        try:
            productos = list(Producto.objects.all())
            if not productos:
                return Response(
                    {
                        "error": {
                            "code": "inventory_empty",
                            "detail": "No hay productos para analizar.",
                        }
                    },
                    status=400,
                )

            api_key = os.environ.get("GEMINI_API_KEY", "").strip()
            if not api_key:
                raise RuntimeError("GEMINI_API_KEY no está configurada.")

            inventory = [
                {
                    field.name: str(getattr(producto, field.name))
                    if field.name in {"precio", "fecha_creacion", "fecha_actualizacion"}
                    else getattr(producto, field.name)
                    for field in Producto._meta.fields
                }
                for producto in productos
            ]
            total_stock = sum(producto.stock for producto in productos)
            total_value = sum(
                (producto.precio * producto.stock for producto in productos),
                Decimal("0.00"),
            )
            metrics = {
                "cantidad_productos": len(productos),
                "unidades_en_stock": total_stock,
                "productos_con_stock_critico": sum(
                    producto.stock < 10 for producto in productos
                ),
                "valor_total_inventario": str(total_value),
            }
            prompt = (
                "Analiza exclusivamente este inventario real y sus métricas. No inventes productos ni "
                "datos. Considera crítico el stock menor que 10 y prioriza recomendaciones concretas "
                "de reposición. Responde solo un objeto JSON con las claves: resumen (texto), "
                "alertas_stock (lista de objetos con producto, stock, prioridad y motivo), "
                "productos_mayor_valor (lista de objetos con producto, valor_inventario y motivo), "
                "recomendaciones (lista de objetos con producto, accion, cantidad_sugerida y "
                "justificacion). Si no hay elementos, devuelve listas vacías.\n\n"
                f"Métricas: {json.dumps(metrics, ensure_ascii=False)}\n"
                f"Productos: {json.dumps(inventory, ensure_ascii=False)}"
            )
            upstream = requests.post(
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-3.5-flash-lite:generateContent?key={api_key}",
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=8,
            )
            if not upstream.ok:
                response_text = _redact_sensitive_values(upstream.text)
                logger.error(
                    "Gemini inventory analysis returned HTTP %s: %s",
                    upstream.status_code,
                    response_text,
                )
                return JsonResponse(
                    {
                        "error": "La API de Gemini rechazó la solicitud.",
                        "status_code": upstream.status_code,
                        "response": response_text,
                    },
                    status=500,
                )

            content = upstream.json()["candidates"][0]["content"]["parts"][0]["text"]
            analysis = json.loads(content)
            if (
                not isinstance(analysis, dict)
                or not isinstance(analysis.get("resumen"), str)
                or any(
                    not isinstance(analysis.get(key), list)
                    for key in ("alertas_stock", "productos_mayor_valor", "recomendaciones")
                )
            ):
                raise ValueError("Unexpected analysis structure")
            return Response({"metricas": metrics, "analisis": analysis})
        except Exception as error:
            error_message = _redact_sensitive_values(
                str(error) or "Error inesperado en el análisis de inventario."
            )
            logger.error("Gemini inventory analysis failed: %s", error_message)
            error_response = {"error": error_message}
            if request.user.is_staff or request.user.is_superuser:
                error_response["traceback"] = _redact_sensitive_values(
                    traceback.format_exc()
                )
            return JsonResponse(error_response, status=500)
