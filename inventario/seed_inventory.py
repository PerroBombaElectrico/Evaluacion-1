from django.db import connection, transaction

from .models import Producto


PRODUCTOS_DE_MUESTRA = (
    {
        "nombre": "Monitor 27 pulgadas 4K UHD IPS",
        "descripcion": "Monitor 4K UHD de 27 pulgadas con panel IPS y soporte ajustable.",
        "categoria": "Tecnología",
        "precio": "329990.00",
        "stock": 5,
    },
    {
        "nombre": "Silla ergonómica con soporte lumbar",
        "descripcion": "Silla de oficina regulable con respaldo de malla y soporte lumbar.",
        "categoria": "Oficina",
        "precio": "219990.00",
        "stock": 3,
    },
    {
        "nombre": "Tablet 11 pulgadas 128GB",
        "descripcion": "Tablet Wi-Fi de 11 pulgadas con 128 GB de almacenamiento.",
        "categoria": "Tecnología",
        "precio": "289990.00",
        "stock": 12,
    },
    {
        "nombre": "Impresora láser multifunción WiFi",
        "descripcion": "Impresora monocromática con escáner, copia y conexión Wi-Fi.",
        "categoria": "Oficina",
        "precio": "159990.00",
        "stock": 4,
    },
    {
        "nombre": "Teclado mecánico TKL switches rojos",
        "descripcion": "Teclado mecánico compacto con switches lineales y conexión USB.",
        "categoria": "Tecnología",
        "precio": "64990.00",
        "stock": 18,
    },
    {
        "nombre": "Webcam Full HD con micrófono",
        "descripcion": "Cámara web 1080p con micrófono integrado y cubierta de privacidad.",
        "categoria": "Tecnología",
        "precio": "34990.00",
        "stock": 16,
    },
    {
        "nombre": "SSD NVMe 1TB",
        "descripcion": "Unidad de estado sólido NVMe de 1 TB para equipos compatibles.",
        "categoria": "Tecnología",
        "precio": "79990.00",
        "stock": 20,
    },
    {
        "nombre": "Auriculares inalámbricos con micrófono",
        "descripcion": "Auriculares Bluetooth con micrófono y controles integrados.",
        "categoria": "Tecnología",
        "precio": "59990.00",
        "stock": 14,
    },
    {
        "nombre": "Mouse inalámbrico ergonómico",
        "descripcion": "Mouse óptico inalámbrico con diseño ergonómico y receptor USB.",
        "categoria": "Tecnología",
        "precio": "24990.00",
        "stock": 28,
    },
    {
        "nombre": "Dock USB-C 8 en 1",
        "descripcion": "Estación compacta USB-C con HDMI, USB-A, lector SD y Ethernet.",
        "categoria": "Tecnología",
        "precio": "45990.00",
        "stock": 6,
    },
    {
        "nombre": "Archivador metálico de 4 cajones",
        "descripcion": "Archivador de oficina con cuatro cajones y sistema antivuelco.",
        "categoria": "Oficina",
        "precio": "149990.00",
        "stock": 8,
    },
    {
        "nombre": "Lámpara LED de escritorio regulable",
        "descripcion": "Lámpara LED con intensidad regulable y puerto de carga USB.",
        "categoria": "Oficina",
        "precio": "29990.00",
        "stock": 22,
    },
)


def _lock_seed_transaction():
    if connection.vendor == "postgresql":
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [1397040452])


def _create_missing_sample_products():
    created_count = 0
    existing_count = 0

    for producto in PRODUCTOS_DE_MUESTRA:
        _, created = Producto.objects.get_or_create(
            nombre=producto["nombre"],
            defaults={
                "descripcion": producto["descripcion"],
                "categoria": producto["categoria"],
                "precio": producto["precio"],
                "stock": producto["stock"],
            },
        )
        if created:
            created_count += 1
        else:
            existing_count += 1

    return created_count, existing_count


def seed_sample_products():
    with transaction.atomic():
        _lock_seed_transaction()
        return _create_missing_sample_products()


def seed_sample_products_if_inventory_is_sparse():
    with transaction.atomic():
        _lock_seed_transaction()
        if Producto.objects.count() > 2:
            return 0, 0
        return _create_missing_sample_products()
