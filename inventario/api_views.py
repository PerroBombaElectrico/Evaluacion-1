import json
import logging
import os
from decimal import Decimal

import requests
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

    def post(self, _request):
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

        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            return Response(
                {
                    "error": {
                        "code": "ai_api_key_missing",
                        "detail": "El análisis de IA no está configurado en el servidor.",
                    }
                },
                status=500,
            )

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
            "productos_con_stock_critico": sum(producto.stock < 10 for producto in productos),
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

        try:
            upstream = requests.post(
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-2.5-flash:generateContent?key={api_key}",
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=20,
            )
        except requests.Timeout:
            logger.warning("Gemini inventory analysis timed out")
            return Response(
                {
                    "error": {
                        "code": "ai_service_unavailable",
                        "detail": "El servicio de IA agotó el tiempo de espera. Inténtalo nuevamente.",
                    }
                },
                status=503,
            )
        except requests.ConnectionError:
            logger.warning("Could not connect to Gemini inventory analysis service")
            return Response(
                {
                    "error": {
                        "code": "ai_service_unavailable",
                        "detail": "El servicio de IA no está disponible. Inténtalo nuevamente.",
                    }
                },
                status=503,
            )
        except requests.RequestException:
            logger.exception("Gemini inventory analysis request failed")
            return Response(
                {
                    "error": {
                        "code": "ai_service_error",
                        "detail": "No fue posible completar el análisis de IA.",
                    }
                },
                status=502,
            )

        if upstream.status_code == 429:
            return Response(
                {
                    "error": {
                        "code": "ai_quota_exceeded",
                        "detail": "Se alcanzó el límite de solicitudes del servicio de IA.",
                    }
                },
                status=429,
            )
        if upstream.status_code >= 500:
            logger.warning("Gemini inventory analysis returned HTTP %s", upstream.status_code)
            return Response(
                {
                    "error": {
                        "code": "ai_service_unavailable",
                        "detail": "El servicio de IA no está disponible. Inténtalo nuevamente.",
                    }
                },
                status=503,
            )
        if not upstream.ok:
            logger.warning("Gemini inventory analysis returned HTTP %s", upstream.status_code)
            return Response(
                {
                    "error": {
                        "code": "ai_service_error",
                        "detail": "El servicio de IA rechazó la solicitud de análisis.",
                    }
                },
                status=502,
            )

        try:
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
        except (ValueError, KeyError, IndexError, TypeError):
            logger.warning("Gemini returned an invalid inventory analysis response")
            return Response(
                {
                    "error": {
                        "code": "ai_invalid_response",
                        "detail": "El servicio de IA devolvió una respuesta inválida.",
                    }
                },
                status=502,
            )

        return Response({"metricas": metrics, "analisis": analysis})
