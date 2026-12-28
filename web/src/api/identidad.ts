import { pedir } from './cliente';
import type { CambioCuenta, Cuenta, Perfil } from './tipos';

const raiz = '/identidad/auth';
const raizCuentas = '/identidad/cuentas';

export const identidad = {
  login: (username: string, password: string) =>
    pedir<{ access_token: string }>(`${raiz}/login`, {
      metodo: 'POST',
      cuerpo: { username, password },
    }),
  perfil: (token: string) => pedir<Perfil>(`${raiz}/perfil`, { token }),
  verificar: (username: string, codigo: string, password: string) =>
    pedir<{ mensaje: string }>(`${raiz}/verificar`, {
      metodo: 'POST',
      cuerpo: { username, codigo, password },
    }),
  reenviar: (username: string) =>
    pedir<{ mensaje: string }>(`${raiz}/reenviar`, {
      metodo: 'POST',
      cuerpo: { username },
    }),
  cuentas: (token: string) =>
    pedir<Cuenta[]>(`${raiz}/admin/usuarios`, { token }),
  crearCuenta: (
    token: string,
    tipo: 'encargados' | 'conductores',
    cuerpo: object,
  ) =>
    pedir<{ correo_enviado: boolean }>(`${raizCuentas}/${tipo}`, {
      metodo: 'POST',
      token,
      cuerpo,
    }),
  cambiarEstado: (token: string, id: string, habilitada: boolean) =>
    pedir(`${raizCuentas}/${id}/estado`, {
      metodo: 'PATCH',
      token,
      cuerpo: { habilitada },
    }),
  auditoria: (token: string) =>
    pedir<CambioCuenta[]>(`${raizCuentas}/auditoria`, { token }),
};
