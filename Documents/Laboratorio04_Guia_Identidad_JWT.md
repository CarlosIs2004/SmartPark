**CONSTRUCCIÓN Y EVOLUCIÓN DEL SOFTWARE  |  LABORATORIO 04**

**GUÍA DE LABORATORIO**

**Construcción y Evolución del Software**

Identidad, JWT e integración

![](Aspose.Words.27fbd11c-a547-44b7-9e38-938e267e95bc.001.png)*Usuario, UsuarioRol, registro con código, roles, pruebas y ampliación de CI*

|**Producto de aprendizaje**|**Evidencia de la práctica**|
| :- | :- |
|Registro integrado|POST /auth/registro crea Persona, Usuario y UsuarioRol dentro de una transacción.|
|Correo verificado y autenticación|Código de seis dígitos en Mailpit; login con JWT y rutas protegidas.|
|Pruebas y calidad|Unitarias del código, pruebas HTTP con PostgreSQL de pruebas y build.|
|CI ampliada|Workflow job para integrar-auth.|


|**Resultado de aprendizaje**|
| :- |
|- Implementar el registro integrado de Persona, Usuario y UsuarioRol mediante transacciones.|
|- Aplicar mecanismos de verificación de cuentas mediante códigos enviados por correo electrónico.|
|Implementar la autenticación mediante JWT y la autorización basada en roles.|
|- Aplicar mecanismos de seguridad para proteger credenciales y endpoints REST.|
|- Implementar y ejecutar pruebas unitarias y de integración HTTP con Jest y Supertest.|
|- Ampliar el pipeline de integración continua para validar la evolución del microservicio de identidad.|


1. # **Ejecutar kit laboratorio**
La carpeta ***lab04-kit.zip*** es un conjunto de archivos clases y configuraciones repetitivas colocadas en scripts. Mientras que la carpeta ***plantillas.zip*** contiene los archivos de código fuente, pruebas y configuraciones necesarios para implementar la autenticación y autorización del microservicio de Identidad y Acceso (necesario para ejecución de scripts).

|**Elemento**|**Propósito / modifica**|
| :- | :- |
|**Ejecutables**||
|instalar.ps1|Copia entidades/DTO/controlador/servicio base, SQL incremental y pruebas; instala npm y secretos locales. |
|preparar-db.ps1|Inicia PostgreSQL y Mailpit definidos en YAML manual; aplica el SQL nuevo y crea biblioteca\_test.|
|probar.ps1|Ejecuta unitarias OTP, integración HTTP contra biblioteca\_test y build; |
|**Plantillas**||
|database/02\_auth.sql|Migración incremental: verificación y roles.|
|src/auth/ |Contiene código base parcialmente implementado del módulo auth.|
|docker-compose.lab04.yml|Define un nuevo servicio Docker denominado Mailpit, que permite recibir y visualizar correos electrónicos de prueba sin enviarlos a destinatarios reales.|
|src/test/|Contiene las pruebas automatizadas que verifican el funcionamiento conjunto de los componentes del backend.|
|scripts/ci-job.yml|Contiene la configuración del nuevo job de CI integrar-auth.|

## **Paso 1. Verificar proyecto, ramas y archivos**
- Verificar que no haya cambios pendientes.
- Verificar que la rama de trabajo sea desarrollo. 
- Extraer Lab04\_Kit\_Automatizacion.zip.
- Incorporar en la carpeta raíz del taller.
## **Paso 2. Ejecutar script**
***instalar.ps1*** reutiliza la estructura CRUD entidades, DTO, controlador, servicio BASE, pruebas y database; registra AuthModule, configura DB\_\* para la base de pruebas e instala librerías. Genera JWT\_SECRET y OTP\_PEPPER locales. Verificar que el puerto del script utilizado.

powershell -ExecutionPolicy Bypass -File .\lab04-kit\instalar.ps1



***preparar-db.ps1*** ejecuta el script para modificar tabla usuario y crear tabla verificación\_usuario. Ejecutar el archivo y luego verificar en el SQL el nuevo campo correo\_verificado, la tabla verificacion\_usuario y los roles iniciales (\plantillas\database\02\_authsql). 

![](Aspose.Words.27fbd11c-a547-44b7-9e38-938e267e95bc.002.png)

powershell -ExecutionPolicy Bypass -File .\lab04-kit\preparar-db.ps1

docker compose exec postgres psql -U biblioteca -d biblioteca\_db -c "\dt"

1. # **Verificación de correo**
Implementa un mecanismo de verificación que genere un código aleatorio de seis dígitos, lo proteja mediante HMAC-SHA-256 y utilice una comparación de tiempo constante para validar su autenticidad. 

- Creo el archivo en el backend ***codigo.service.ts*** 

New-Item -ItemType File src/auth/codigo.service.ts

- Importo las librerias  Injectable; ConfigService; createHmac, randomInt, timingSafeEqual. 
- Genero randomInt(0, 1\_000\_000)
- Genero resumen
- Valida el formato del código ingresado

  if (!/^\d{6}$/.test(codigo) || !/^[a-f0-9]{64}$/.test(resumen)) return false;

El código vence a los 10 minutos y se permite un máximo de cinco intentos: estas reglas están en ***auth.service.ts*** y en la tabla verificacion\_usuario. MailService envía el mensaje a Mailpit: el correo no se entrega al exterior.
1. # **Implementar JWT y roles**
- backend/src/auth/***auth.module.ts***

  JWT necesita un módulo que firme tokens y Passport para validarlos. 

- Importar:*** ConfigService; JwtModule; PassportModule
- Añadir: PassportModule y JwtModule.registerAsync

- backend/src/auth/***auth.service.ts*** 

  Implementar el método async login(dto: LoginDto), comparar contraseña con bcrypt, rechazar cuentas no verificadas y firmar el token si las credenciales son correctas.

- A continuación, en backend, se crea la estrategia que valida JWT, este archivo verifica firma y vencimiento del token, comprueba que la cuenta siga activa y obtiene roles actuales de PostgreSQL. 

New-Item -ItemType File src/auth/jwt.strategy.ts

- Importar librerias:  Injectable, UnauthorizedException; ConfigService; PassportStrategy; InjectRepository; ExtractJwt, Strategy; DataSource, Repository; Usuario
- Generar constructor, invocar constructor de clase padre (super).
- Realizar la validación.
- Colocar sentencias.

- Posteriormente se crean los archivos roles.decorator.ts y roles.guard.ts. El decorador declara roles permitidos, mientras que, guard examina los roles del usuario autenticado y permite o deniega el acceso. 

  New-Item -ItemType File src/auth/roles.decorator.ts

  New-Item -ItemType File src/auth/roles.guard.ts

**roles.decorator.ts**

import { SetMetadata } from '@nestjs/common';

export const Roles = (...roles: string[]) => SetMetadata('roles', roles);

**roles.guard.ts**

import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

import { Reflector } from '@nestjs/core';



@Injectable()

export class RolesGuard implements CanActivate {

`  `constructor(private readonly reflector: Reflector) {}



`  `canActivate(context: ExecutionContext): boolean {

`    `const permitidos = this.reflector.getAllAndOverride<string[]>('roles', [

`      `context.getHandler(), context.getClass(),

`    `]);

`    `if (!permitidos?.length) return true;

`    `const usuario = context.switchToHttp().getRequest().user as { roles?: string[] } | undefined;

`    `if (permitidos.some(rol => usuario?.roles?.includes(rol))) return true;

`    `throw new ForbiddenException('Permiso insuficiente');

`  `}

}

El controlador auth.controller.ts instalado ya usa @UseGuards(AuthGuard('jwt'), RolesGuard) y @Roles('ADMINISTRADOR') en GET /auth/admin/usuarios. Así, sin token - 401; con token de LECTOR - 403; con ADMINISTRADOR - 200.
- ## Proteger CRUD Persona,** actualmente las rutas son públicas, una vez introducido JWT deben quedar restringidas al Administrador. Trabajar en los archivos backend/src/persona/***persona.controller.ts***. Repetir en rol.controller.ts.
- Agregar las librerías recientes.
- Proteger los endpoints mediante autenticación y autorización.
- Ejecutamos (los archivos necesarios para JWT/OTP ya existen)


**Continua Docker, esquemas y pruebas >>**
Página 1
