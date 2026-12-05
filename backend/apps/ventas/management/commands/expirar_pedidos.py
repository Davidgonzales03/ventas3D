from django.core.management.base import BaseCommand

from apps.ventas.devoluciones import dias_para_devolver, expirar_vencidas
from apps.ventas.services import expirar_pendientes, horas_para_pagar_qr


class Command(BaseCommand):
    help = (
        'Cancela los pedidos y preventas con pago QR no pagados dentro del plazo (y libera su stock), '
        'y vence las devoluciones cuyos productos no llegaron a tiempo.'
    )

    def handle(self, *args, **options):
        ventas, preventas = expirar_pendientes()
        devoluciones = expirar_vencidas()
        self.stdout.write(self.style.SUCCESS(
            f'Plazo: {horas_para_pagar_qr()} h. Pedidos cancelados: {ventas}. Preventas canceladas: {preventas}.\n'
            f'Plazo para devolver: {dias_para_devolver()} días. Devoluciones vencidas: {devoluciones}.'
        ))
