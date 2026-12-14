import { pedir } from './cliente';
import type { Cuenta, Perfil } from './tipos';

const raiz = '/identidad/auth';

export interface Registro {
  nombres: string;
  apellidos: string;
  identificacion: string;
  correo: string;
  username: string;
  password: string;
}

export const identidad = {
  login: (username: string, password: string) =>
    pedir<{ access_token: string }>(`${raiz}/login`, {
      metodo: 'POST',
      cuerpo: { username, password },
    }),
  perfil: (token: string) => pedir<Perfil>(`${raiz}/perfil`, { token }),
  verificar: (username: string, codigo: string) =>
    pedir<{ mensaje: string }>(`${raiz}/verificar`, {
      metodo: 'POST',
      cuerpo: { username, codigo },
    }),
  reenviar: (username: string) =>
    pedir<{ mensaje: string }>(`${raiz}/reenviar`, {
      metodo: 'POST',
      cuerpo: { username },
    }),
  registrar: (cuerpo: Registro) =>
    pedir<{ mensaje: string }>(`${raiz}/registro`, { metodo: 'POST', cuerpo }),
  cuentas: (token: string) =>
    pedir<Cuenta[]>(`${raiz}/admin/usuarios`, { token }),
};
