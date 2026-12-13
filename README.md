# ProofCareer — MVP de demostración

> **DEMO.** Todos los datos son ficticios. La verificación de identidad, la verificación de
> empresas (KYB), el correo, el almacenamiento de evidencias y el libro mayor (blockchain) están
> **simulados**. Ninguna transacción es real y ninguna credencial de esta demo acredita nada sobre
> personas reales. La autenticación es un **selector de rol de demostración**: no la despliegues
> públicamente.

ProofCareer es una plataforma de empleo con **experiencia laboral verificable**: el candidato
declara su historial, lo acredita mediante métodos con alcance explícito (RR. HH. de la empresa,
correo corporativo o revisión documental), recibe credenciales firmadas cuya integridad se ancla
por lotes en un libro mayor permisionado (simulado aquí) y las reutiliza en candidaturas de
**Instant Apply**, compartiendo solo lo que elige. La blockchain es infraestructura de integridad,
no un negocio de tokens.

Interfaz en español; código en inglés.

---

## Índice

1. [Puesta en marcha](#puesta-en-marcha)
2. [Comandos](#comandos)
3. [Guion de demostración](#guion-de-demostración)
4. [Arquitectura](#arquitectura)
5. [Modelo de confianza y criptografía](#modelo-de-confianza-y-criptografía)
6. [Matriz de roles y permisos](#matriz-de-roles-y-permisos)
7. [Rutas](#rutas)
8. [API](#api)
9. [Datos de demostración](#datos-de-demostración)
10. [Pruebas y resultados](#pruebas-y-resultados)
11. [Privacidad, seguridad y abuso](#privacidad-seguridad-y-abuso)
12. [Migrar a PostgreSQL](#migrar-a-postgresql)
13. [Limitaciones conocidas](#limitaciones-conocidas)

---

## Puesta en marcha

Requisitos: **Node.js ≥ 20.9** (probado con Node 22) y npm. No hace falta ninguna base de datos
externa: la demo usa SQLite en `prisma/dev.db`.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run setup
```

```bash
npm run dev
```

Abre <http://localhost:3000> y entra en **/demo** para elegir un rol.

- `npm install` ejecuta `prisma generate` (cliente en `src/generated/prisma`).
- `npm run setup` aplica las migraciones y carga los datos de demostración.
- `better-sqlite3` es un módulo nativo: si tu instalación usó `--ignore-scripts`, ejecuta
  `npm rebuild better-sqlite3`.

Para restablecer la demo en cualquier momento: `npm run db:reset`, o el botón
**«Restablecer demo»** en `/demo` (pide escribir `RESTABLECER`).

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo (puerto 3000). |
| `npm run build` / `npm start` | Compilación y servidor de producción. |
| `npm run setup` | `prisma migrate deploy` + datos de demostración. |
| `npm run db:seed` | Vuelve a cargar los datos de demostración (borra los actuales). |
| `npm run db:reset` | Recrea la base de datos desde las migraciones y la siembra. |
| `npm test` | Pruebas unitarias y de aceptación (Vitest) sobre `prisma/test.db`. |
| `npm run test:e2e` | Pruebas de extremo a extremo (Playwright). Requiere `npm run build` antes; usa `prisma/e2e.db` y el puerto 3200. |
| `npm run lint` | ESLint (configuración de Next.js). |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run verify:demo` | Reverifica desde la línea de comandos todas las credenciales de la base de datos local (firma, coherencia, emisor, estado, caducidad e inclusión Merkle). |

Las pruebas nunca tocan `prisma/dev.db`.

## Guion de demostración

Todo se hace desde **/demo**, que muestra las personas de demostración agrupadas por rol, tres
recorridos guiados, ejemplos de denegación de acceso y la **bandeja de correo simulada** (donde
llegan los códigos OTP y las invitaciones; no se envía nada real).

### 1. Candidato: de la experiencia declarada a la candidatura (≈ 5 min)

1. Entra como **Alejandro Martínez**. El panel muestra su línea temporal: tres empleos
   acreditados (NovaTech por RR. HH., CloudStack por RR. HH., Digital Systems por revisión
   documental), una comprobación de correo corporativo que **solo** acredita el control del
   dominio, y WebStudio pendiente (empresa aún no registrada).
2. **Mis credenciales → Añadir experiencia**: declara un empleo y elige método.
   - *Correo corporativo*: el código llega a la bandeja simulada de `/demo`. Al confirmarlo se
     emite una credencial con **solo** `emailDomain`; el cargo y las fechas siguen sin acreditar.
   - *Revisión documental*: el documento es sintético; solo se pueden pedir los campos que ese
     tipo de documento respalda.
3. **Ofertas → Senior Backend Engineer (NovaTech)**: la compatibilidad explica cada requisito
   como cumplido / pendiente de acreditar / no cumplido, con su base (nunca rechaza ni ordena).
4. **Instant Apply**: elige qué credenciales y datos compartir (salario y disponibilidad
   desmarcados por defecto), responde la pregunta esencial, revisa la vista previa y confirma.
   Obtienes un recibo con huella SHA-256. Repetir el envío devuelve el mismo recibo.
5. **Compartir**: crea un enlace de verificación con caducidad, ábrelo en una ventana privada
   (`/verify/<token>`) y revócalo.

### 2. Empresa: verificación, oferta y ATS (≈ 5 min)

1. Entra como **Raúl Sánchez** (RR. HH. de NovaTech): en **Credenciales** está la solicitud de
   Sergio. Apruébala total o parcialmente: solo puedes acreditar campos solicitados.
2. Entra como **Marta Vidal** (reclutadora): en **Ofertas → Candidaturas** de Senior Backend
   Engineer verás el tablero por fases con el snapshot compartido por cada candidato (no su perfil
   vivo, ni evidencias, ni salario si no lo compartió). Mueve una candidatura, añade una nota
   interna (invisible para el candidato) o envía un mensaje.
3. Entra como **Lucía Torres**: en **Candidaturas** verás el cambio de fase y el mensaje, pero
   no la nota interna. Puedes retirarte.
4. Entra como **Diego Romero** (CloudStack): Alejandro tiene una **disputa** abierta sobre su
   fecha de fin. «Corregir» emite la versión 2 de la credencial; la original queda sustituida,
   nunca se sobrescribe.

### 3. Plataforma: KYB, revisión, moderación y libro mayor (≈ 4 min)

1. Entra como **Óscar Molina** (Digital Systems, KYB pendiente): puede preparar borradores,
   pero **Publicar** se rechaza.
2. Entra como **Sofía Herrera** (administración) → **Organizaciones**: aprueba Digital Systems.
   Vuelve como Óscar y publica.
3. **Revisiones**: la administración asigna revisores, pero **no** puede decidir. Entra como
   **Nuria Blanco** (revisora asignada) para aprobar la evidencia sintética de Lucía.
4. **Denuncias**: la oferta *DevOps Engineer* está denunciada; resuélvela (descartar, pausar,
   suspender empresa). Las ofertas que piden pagar al candidato quedan en revisión manual.
5. **Libro mayor**: el lote 2 está en **FALLIDO** (fallo simulado del nodo RPC). «Reintentar»
   lo confirma una sola vez; el reintento de un lote confirmado se rechaza. Puedes inyectar un
   fallo con «Simular fallo en el siguiente anclaje».
6. **Panel**: tramita la solicitud de privacidad de Elena y consulta el registro de auditoría.

### Comprobaciones de seguridad visibles

`/demo` enlaza ejemplos: un reclutador que intenta ver el tablero de otra empresa (no
encontrado), un reclutador en la bandeja de emisión (acceso denegado), un enlace caducado y un
enlace inexistente.

## Arquitectura

```text
┌──────────────────────────── Navegador ────────────────────────────┐
│  Next.js App Router (React 19, Server Components, Server Actions) │
│  Tailwind v4 · componentes accesibles (Radix Dialog) · español    │
└───────────────┬───────────────────────────────┬───────────────────┘
                │ Server Actions (formularios)  │ REST /api/** (JSON, CSRF)
┌───────────────▼───────────────────────────────▼───────────────────┐
│ Capa de autorización: Actor derivado en el servidor (cookie HMAC  │
│ de la demo) · rol · pertenencia a la organización · propiedad     │
├───────────────────────────────────────────────────────────────────┤
│ Servicios de dominio (src/server/services)                        │
│  claims · reviews · credentials · applications · jobs · matching  │
│  organizations · sharing · privacy · reports · ledger · admin     │
├──────────────┬───────────────────────┬────────────────────────────┤
│ Cripto       │ Outbox transaccional  │ Puerto LedgerPort          │
│ JCS · Ed25519│ (anclajes, correos    │  MockLedger (por defecto)  │
│ compromisos  │  simulados)           │  BesuLedger (opcional, no  │
│ Merkle       │                       │  incluido: contracts/)     │
├──────────────┴───────────────────────┴────────────────────────────┤
│ Prisma 7 + SQLite (better-sqlite3)  ·  migrable a PostgreSQL      │
│ Datos personales, evidencias (simuladas) y credenciales: OFF-CHAIN│
└───────────────────────────────────────────────────────────────────┘
          Solo raíces Merkle de lotes de compromisos ──► libro mayor
          (simulado; en producción, Besu QBFT con ≥ 4 validadores)
```

Estructura principal:

```text
prisma/                 esquema, migraciones y siembra
src/app/(public)/       portada, precios, demo, onboarding, /verify/[token]
src/app/app/            área de candidato
src/app/company/        área de empresa (KYB, equipo, ofertas, ATS, credenciales)
src/app/admin/          administración y revisores
src/app/api/            API REST
src/server/auth/        sesión de demo y comprobaciones de autorización
src/server/services/    lógica de dominio (toda escritura pasa por aquí)
src/server/crypto/      JSON canónico, firma, compromisos, Merkle
src/server/ledger/      LedgerPort + MockLedger
src/server/seed/        escenario de demostración
contracts/              AnchorRegistry.sol y notas del adaptador Besu (opcional)
tests/                  Vitest (unitarias + aceptación) · e2e/ Playwright
```

## Modelo de confianza y criptografía

| Método | Quién acredita | Qué puede acreditar |
| --- | --- | --- |
| RR. HH. autorizado | Persona emisora de una empresa **verificada** | Empleador, cargo, inicio, fin (lo que se solicite y apruebe) |
| Correo corporativo (OTP) | La plataforma | **Solo** el control de una dirección del dominio en ese momento (`emailDomain`). Nunca cargo ni fechas. |
| Revisión documental | Revisor de la plataforma **asignado** | Solo los campos que respalda el tipo de documento (certificado: todos; contrato: empleador, cargo, inicio; vida laboral: empleador y fechas). Documentos sintéticos. |

- **Credencial**: carga útil inspirada en W3C VC 2.0, serializada en JSON canónico (estilo JCS) y
  firmada con Ed25519 (clave de demostración derivada de `CREDENTIAL_SIGNING_SEED`, con
  separación de dominio). Caduca a los 2 años (revalidación).
- **Compromiso**: `SHA-256(dominio ‖ nonce aleatorio de 32 bytes ‖ carga canónica ‖ firma)`. El
  nonce es privado del titular; sin él, la raíz anclada no permite relacionar a la persona.
- **Lotes Merkle**: hojas con prefijo `0x00`, nodos con `0x01` (evita ataques de segunda
  preimagen); la raíz se ancla vía *outbox* transaccional. Los reintentos son idempotentes
  (raíz única en el libro mayor).
- **Corrección**: nunca se sobrescribe; se emite la versión `n+1` con `supersedesId` y la
  anterior pasa a **SUSTITUIDA**. No se puede ampliar el alcance con una corrección.
- **Revocación**: registro de estado fuera de la cadena; el motivo es privado.
- **Verificación** (`/verify/[token]`, `npm run verify:demo`): firma, coherencia entre lo
  mostrado y lo firmado, emisor verificado, estado, caducidad e inclusión Merkle en una raíz
  anclada. La integridad **no** demuestra que el contenido sea verdadero; la confianza depende
  del emisor y del método.

## Matriz de roles y permisos

✔ = permitido · ✖ = denegado · «propio» = solo sus recursos · «org» = solo su organización

| Acción | Candidato | Admin. de empresa | RR. HH. emisor | Reclutador | Revisor | Admin. plataforma |
| --- | --- | --- | --- | --- | --- | --- |
| Gestionar perfil, experiencias, privacidad | propio | ✖ | ✖ | ✖ | ✖ | ✖ |
| Solicitar verificación / disputar | propio | ✖ | ✖ | ✖ | ✖ | ✖ |
| Crear enlaces de verificación | propio | ✖ | ✖ | ✖ | ✖ | ✖ |
| Postularse (Instant Apply) / retirarse | propio | ✖ | ✖ | ✖ | ✖ | ✖ |
| Datos y KYB de la empresa, equipo | ✖ | org | ✖ | ✖ | ✖ | ✖ |
| Crear y publicar ofertas | ✖ | org (si KYB aprobado) | ✖ | org (si KYB aprobado) | ✖ | ✖ |
| Ver candidaturas (snapshot), mover fases, notas | ✖ | org | ✖ | org | ✖ | ✖ |
| Aprobar solicitudes RR. HH. / emitir | ✖ | org (si KYB aprobado) | org (si KYB aprobado) | ✖ (salvo permiso explícito `canIssue`) | ✖ | ✖ |
| Corregir credenciales emitidas | ✖ | org | org | ✖ | las suyas (documental) | ✖ (no reatestigua) |
| Revocar credenciales | ✖ | org | org | ✖ | las suyas | ✔ (fraude, clave) |
| Decidir revisión documental | ✖ | ✖ | ✖ | ✖ | solo asignadas | ✖ (solo asigna) |
| KYB de empresas, moderación, denuncias, libro mayor, privacidad | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ |

Reglas transversales:

- El rol y la organización **se derivan siempre en el servidor** (cookie de sesión firmada con
  HMAC → usuario → pertenencias activas). Nunca se aceptan del cliente.
- Recursos de otra organización o de otra persona → **404** (no se revela su existencia); rol
  insuficiente → **403**; sin sesión → **401**; conflicto de estado → **409**; validación → **422**.
- Los reclutadores solo ven el **snapshot** que el candidato compartió al postularse: nunca el
  perfil vivo, evidencias, nonces ni datos no seleccionados.
- El selector de rol de `/demo` está etiquetado como DEMO y **no** es un mecanismo de autenticación
  de producción.

## Rutas

| Ruta | Descripción |
| --- | --- |
| `/` | Portada con propuesta de valor y avisos DEMO. |
| `/pricing` | Planes para empresas y simulador de ingresos (los candidatos no pagan). |
| `/demo` | Selector de rol, recorridos, ejemplos de seguridad, bandeja simulada, restablecer. |
| `/onboarding/candidate` | Alta en 5 pasos: cuenta, identidad simulada, perfil, experiencia, verificación. |
| `/onboarding/company` | Alta de empresa: cuenta, datos de la empresa, KYB pendiente. |
| `/verify/[token]` | Verificación pública de un enlace compartido (no indexable, sin referer). |
| `/app` | Panel del candidato, línea temporal y notificaciones. |
| `/app/profile` | Perfil profesional, preferencias privadas, importación de CV de muestra. |
| `/app/credentials`, `/new`, `/[id]` | Experiencias, solicitudes, credenciales, versiones, disputas, enlaces. |
| `/app/jobs`, `/[id]` | Ofertas con filtros y compatibilidad explicada; Instant Apply. |
| `/app/applications`, `/[id]` | Candidaturas, recibo, fases, mensajes, retirada. |
| `/app/settings/privacy` | Visibilidad, exportación de datos y solicitudes RGPD. |
| `/company` | Panel de empresa (o invitaciones pendientes). |
| `/company/verification` | Estado KYB y reenvío. |
| `/company/team` | Invitaciones, roles y permiso de emisión. |
| `/company/jobs`, `/new`, `/[id]/applicants` | Ofertas y ATS por fases. |
| `/company/credentials`, `/[id]` | Bandeja de verificación, credenciales emitidas, corrección, revocación y disputas. |
| `/admin` | Indicadores, solicitudes de privacidad, retención y auditoría. |
| `/admin/organizations` | Decisiones KYB. |
| `/admin/reviews` | Cola de revisión documental (revisores) y asignación (administración). |
| `/admin/disputes`, `/admin/reports` | Disputas, denuncias y ofertas en revisión. |
| `/admin/ledger` | Lotes anclados, reintentos, conciliación e inyección de fallos. |

## API

Todas las rutas devuelven JSON, `Cache-Control: no-store` y errores con la forma
`{ "error": { "code", "message", "details" } }`. Las peticiones que modifican datos exigen
mismo origen (`Origin`) o la cabecera `x-requested-with: proofcareer` (protección CSRF) y la
cookie de sesión de la demo.

| Método y ruta | Uso |
| --- | --- |
| `GET /api/health` | Estado y salud del libro mayor simulado. |
| `POST /api/claims` | Declarar experiencia. |
| `POST /api/claims/{id}/verification-requests` | Solicitar verificación (`HR_ATTESTATION`, `CORPORATE_EMAIL`, `DOCUMENT_REVIEW`). |
| `POST /api/verification-requests/{id}/otp` | Confirmar el código OTP. |
| `POST /api/reviews/{id}/decision` | Aprobar (campos), pedir información o rechazar. |
| `POST /api/credentials/{id}/dispute` · `revoke` · `correct` | Disputa, revocación y corrección (nueva versión). |
| `GET /api/credentials/{id}/proof` | Prueba de integridad (el nonce solo para el titular). |
| `POST /api/organizations` | Registrar empresa (KYB pendiente). |
| `POST /api/admin/organizations/{id}/decision` | Decisión KYB. |
| `GET/POST /api/jobs` · `POST /api/jobs/{id}/publish` | Ofertas. |
| `POST /api/jobs/{id}/applications` | Instant Apply (idempotente con `idempotencyKey`). |
| `GET /api/jobs/{id}/applications` | ATS de la empresa propietaria: snapshots compartidos (otra empresa → 404). |
| `PATCH /api/applications/{id}/stage` · `POST …/withdraw` | Fase (empresa) y retirada (candidato). |
| `POST /api/share-grants` · `DELETE /api/share-grants/{id}` | Enlaces de verificación. |
| `GET /api/verify/{token}` | Verificación legible por máquina (404 inexistente, 410 caducado o revocado). |
| `POST /api/privacy/requests` · `GET /api/privacy/export` | Derechos RGPD. |
| `POST /api/reports` | Denunciar ofertas, candidaturas u organizaciones. |

Ejemplo (con la cookie obtenida al entrar en `/demo`):

```bash
curl -s -X POST http://localhost:3000/api/claims -H 'content-type: application/json' -H 'x-requested-with: proofcareer' -b 'pc_demo_session=…' -d '{"employerLabel":"WebStudio","role":"Developer","startDate":"2018-01-01","endDate":"2019-01-01"}'
```

## Datos de demostración

| Persona | Rol | Escenario |
| --- | --- | --- |
| Alejandro Martínez | Candidato (visible para reclutadores) | 3 empleos acreditados, correo corporativo, WebStudio pendiente, disputa abierta con CloudStack, candidatura en revisión. |
| Lucía Torres | Candidata (perfil privado) | Credencial documental **caducada**, revisión documental pendiente, credencial cuyo anclaje **falló**, entrevista en NovaTech, denuncia de una oferta. |
| Sergio Navarro | Candidato | Solicitud RR. HH. pendiente en NovaTech; candidatura enviada. |
| Elena Castro | Candidata (identidad sin verificar) | Oferta recibida; solicitud de acceso RGPD. |
| Pablo Herrera | Candidato | Candidatura rechazada. |
| Laura Gómez · Raúl Sánchez · Marta Vidal | NovaTech (plan Pro): admin · RR. HH. · reclutadora | Empresa verificada. |
| Diego Romero · Irene Prieto | CloudStack Labs (plan Starter): admin · reclutadora | Emisor verificado. |
| Óscar Molina | Digital Systems (plan Free): admin | KYB **pendiente**. |
| Nuria Blanco · Hugo Ramos | Revisores | Nuria tiene asignada la evidencia de Lucía. |
| Sofía Herrera | Administración de la plataforma | KYB, moderación, libro mayor, privacidad. |

Ocho ofertas (publicadas, borrador, pausada, denunciada), seis candidaturas en distintas fases,
una disputa, un anclaje fallido, una oferta denunciada y dos enlaces de verificación:

- vigente: `/verify/demo-alejandro-enlace-vigente-0001`
- caducado: `/verify/demo-alejandro-enlace-caducado-0001`

## Pruebas y resultados

Pruebas incluidas:

- `tests/crypto.test.ts`: JSON canónico, firma y detección de manipulación, compromisos y
  pruebas Merkle (árboles de tamaño impar incluidos).
- `tests/matching.test.ts`: años acreditados sin doble cómputo y explicaciones de requisitos
  (lo declarado nunca se presenta como acreditado; lo ausente no descarta).
- `tests/acceptance.test.ts`: criterios de aceptación 1–13 del brief contra los servicios reales
  y una base de datos sembrada.
- `e2e/*.spec.ts`: recorridos en navegador (escritorio y móvil), navegación por teclado, API y
  aislamiento entre empresas.

### Resultados verificados

Última ejecución completa (13-12-2026, Node 22.23, Linux, Chromium de Playwright 1.63):

| Comprobación | Resultado |
| --- | --- |
| `npm run typecheck` | Sin errores. |
| `npm run lint` | Sin errores ni avisos. |
| `npm test` | 3 ficheros, **31/31** pruebas superadas (≈ 7 s). |
| `npm run build` | Compilación de producción correcta (53 rutas, todas dinámicas). |
| `npm run test:e2e` | **12/12** superadas: 11 en escritorio y 1 en móvil (Pixel 7). |

Cobertura de los criterios de aceptación del brief:

| # | Criterio | Dónde se comprueba |
| --- | --- | --- |
| 1 | Una organización no verificada no publica ni emite | `acceptance` §1 · e2e «KYB pendiente» |
| 2 | El correo nunca acredita cargo ni fechas | `acceptance` §2 |
| 3 | Un revisor no autorizado no puede aprobar | `acceptance` §3 |
| 4 | La corrección crea una sucesora; no se sobrescribe | `acceptance` §4 |
| 5 | Revocada o caducada → no válida hoy | `acceptance` §5 |
| 6 | Contenido manipulado → falla firma y prueba | `acceptance` §6 · `crypto.test.ts` |
| 7 | Fallo de anclaje pendiente/fallido; el reintento no duplica | `acceptance` §7 · e2e «reintento» |
| 8 | Solo se comparte lo seleccionado | `acceptance` §8–9 · e2e API de ATS |
| 9 | Envío duplicado → mismo recibo o conflicto | `acceptance` §8–9 |
| 10 | Un reclutador no accede a otra empresa ni a perfiles no compartidos | `acceptance` §10 · e2e seguridad |
| 11 | El candidato ve los cambios del ATS y puede retirarse | `acceptance` §11 · e2e flujo completo |
| 12 | Un enlace caducado no funciona | `acceptance` §12 · e2e público y API (410) |
| 13 | Flujo de privacidad sin falso «borrado en cadena» | `acceptance` §13 |
| 14 | Navegación móvil y por teclado | e2e `mobile.spec.ts` y prueba de teclado |
| 15 | Build, lint y pruebas | tabla anterior |

Notas honestas sobre las pruebas:

- Las pruebas de aceptación se ejecutan contra la capa de servicios (la misma que usan las
  páginas y la API), no contra cada pantalla.
- La prueba de teclado espera a que la página esté hidratada: si se pulsa «Saltar al contenido»
  durante la hidratación, el foco puede no moverse hasta que React termina.
- No se ha hecho una auditoría WCAG completa ni pruebas con lectores de pantalla reales.

## Privacidad, seguridad y abuso

- **Minimización**: las candidaturas guardan un snapshot con exactamente lo seleccionado; el
  salario y la disponibilidad se comparten solo si se marcan. Sin filtros por atributos
  protegidos, sin puntuación global de reputación, sin ranking ni rechazo automático por IA.
- **Evidencias**: simuladas (`mock-object-store://…`), nunca se muestran rutas de
  almacenamiento, retención por defecto de 30 días tras la revisión.
- **Registro**: la auditoría filtra claves sensibles (OTP, nonce, firma, carga firmada,
  evidencias, secretos, tokens); los tokens de enlaces se guardan solo como hash.
- **OTP**: 6 dígitos, hash con separación de dominio, 15 minutos, 5 intentos, límite de envíos.
- **Supresión (RGPD art. 17)**: se suprimen fuera de la cadena perfil, experiencias, evidencias,
  credenciales, enlaces y contenido de candidaturas, y los vínculos privados (nonce y ruta
  Merkle). Las raíces ya ancladas **no** se borran: no contienen datos personales y, sin esos
  vínculos, no son atribuibles. La interfaz lo explica y **no** lo presenta como un borrado en
  la blockchain.
- **Abuso**: las ofertas que piden pagos al candidato quedan en revisión manual; tres denuncias
  abiertas envían una oferta a revisión; las empresas suspendidas pausan sus ofertas.
- **Cabeceras**: `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy`; `/verify/*` con `no-referrer`, `noindex` y `no-store`.
- Antes de producción harían falta: autenticación real (p. ej. OIDC + MFA), EIPD/DPIA, base
  jurídica por tratamiento, contratos de encargado, KMS/HSM para claves, almacenamiento de
  evidencias cifrado, límites de tasa distribuidos y pruebas de penetración.

## Migrar a PostgreSQL

1. En `prisma/schema.prisma` cambia `provider = "sqlite"` por `provider = "postgresql"`.
2. Sustituye el adaptador: `npm i @prisma/adapter-pg pg` y en `src/server/db.ts` usa
   `new PrismaPg({ connectionString: process.env.DATABASE_URL })` en lugar de
   `PrismaBetterSqlite3`.
3. Pon `DATABASE_URL="postgresql://usuario:clave@host:5432/proofcareer"` en `.env`.
4. Borra `prisma/migrations` (son específicas de SQLite) y genera una migración inicial nueva:
   `npx prisma migrate dev --name init`.
5. `npm run db:seed`.

Los campos JSON y enums ya son compatibles; con PostgreSQL conviene además usar `jsonb` con
índices GIN para búsquedas sobre requisitos y habilidades.

## Limitaciones conocidas

- **Todo es simulado**: identidad, KYB, correo (bandeja en `/demo`), almacenamiento de evidencias
  (documentos sintéticos) y libro mayor (`MockLedger`, persistido en la tabla `MockChainTx`).
  No hay transacciones reales ni se ha desplegado el contrato de `contracts/`.
- **Clave de firma única de demostración** derivada de una semilla del `.env`; no hay rotación,
  registro de confianza de emisores ni KMS.
- **Autenticación de demostración**: cookie firmada con HMAC y selector de rol; sin contraseñas,
  MFA ni gestión de sesiones. No desplegar públicamente.
- **Límites de tasa en memoria** (por proceso); en producción, un almacén compartido.
- **Anclaje síncrono**: la cola se procesa al emitir y desde `/admin/ledger`; no hay un *worker*
  en segundo plano.
- **SQLite** para la demo; sin búsquedas de texto completo ni concurrencia de escritura alta.
- **Páginas de recursos ajenos**: muestran la pantalla «No encontrado», pero por el streaming de
  `loading.tsx` el código HTTP de esas páginas es 200 (la API sí devuelve 404).
- **Sin perfiles públicos ni búsqueda de talento**: la visibilidad «para reclutadores» queda
  preparada en el modelo, pero los reclutadores solo ven candidaturas y enlaces compartidos.
- **Pagos y planes**: el plan limita ofertas y reclutadores, pero no hay cobro (la página de
  precios es informativa).
- **Accesibilidad**: navegación por teclado, foco visible, enlace «Saltar al contenido» y
  etiquetas ARIA; no se ha hecho una auditoría WCAG completa con lectores de pantalla.
