# ÁgilU

App móvil para pre-ordenar alimentos en cafeterías universitarias: el alumno ve el
menú del día, arma su pedido para una hora de recogida, paga por transferencia y
recoge con un código o QR; el encargado administra el menú, valida pagos y prepara
pedidos en un panel y consulta el reporte de su cafetería.

**Stack:** Flutter + Firebase (Auth, SQL Connect, Cloud Functions, Storage, Cloud Messaging)
· **Arquitectura:** MVVM · **Metodología:** Scrum

**Versión a revisar:** rama `main`. Cada historia de usuario se desarrolla en su
propia rama `feature/hu-XX-…` y se une a `main` por pull request.

## Equipo
- Banda López Mildred Mariana — Flutter / UI
- Juarez Cruz Juan Diego — Firebase / Backend
- Vargas Vargas Zayda Fernanda — Diseño de interfaces

Tablero: https://trello.com/b/Hbim6YjX

## Requisitos

| Herramienta | Versión probada |
| --- | --- |
| Flutter / Dart | 3.41.6 / 3.11 |
| Node.js | 22 (funciones) — 24 funciona para las pruebas |
| Java | 21 (emuladores de Firebase) |
| Firebase CLI | 15.x (`npm install -g firebase-tools`) |
| FlutterFire CLI | `dart pub global activate flutterfire_cli` |
| Windows (opcional) | Visual Studio 2022 17.10 o superior con "Desarrollo para el escritorio con C++" |

## Configuración

1. Instalar dependencias:
   ```bash
   flutter pub get
   ```
2. Generar la configuración local de Firebase (no se versiona y no contiene secretos):
   ```bash
   flutterfire configure --project=agilu-a232a
   ```
   Crea `lib/firebase_options.dart` y `android/app/google-services.json`. Para solo
   compilar o correr pruebas sin acceso al proyecto, copia el ejemplo con valores
   ficticios: `cp tool/firebase_options.ejemplo.dart lib/firebase_options.dart`.
3. Variables de compilación (`--dart-define`):

   | Variable | Valores | Efecto |
   | --- | --- | --- |
   | `SUPABASE_URL` | `https://<ref>.supabase.co` / sin definir | Comprobantes y fotos en Supabase Storage (sin plan Blaze) |
   | `SUPABASE_KEY` | llave publicable de Supabase | Va junto con `SUPABASE_URL`; es un valor público, no un secreto |
   | `EMULADORES` | `true` / sin definir | Conecta Auth, SQL Connect y Functions a los emuladores locales |

   No hay llaves ni contraseñas que configurar en la app. Las funciones usan las
   credenciales por defecto del proyecto en Google Cloud.

## Cómo ejecutar

**Contra los emuladores (recomendado para revisar, con datos ficticios):**
```bash
firebase emulators:start --only auth,dataconnect,functions --project demo-agilu
```
En otra terminal:
```bash
node test_dataconnect/sembrar.js
flutter run --dart-define=EMULADORES=true
```
En un **teléfono Android por USB**, reenvía los puertos y usa `127.0.0.2` (los SDK de
Firebase cambian `localhost` y `127.0.0.1` por `10.0.2.2`, que solo existe en la
máquina virtual de Android Studio):
```bash
adb reverse tcp:9099 tcp:9099
adb reverse tcp:9399 tcp:9399
flutter run --dart-define=EMULADORES=true --dart-define=FIREBASE_HOST=127.0.0.2
```

**Registro:** en dos pasos, primero datos personales (nombre, apellidos y teléfono
opcional) y después las credenciales (correo y contraseña con confirmación). Toda
cuenta nueva es de **alumno**.

**Solicitar trabajo:** desde el inicio de sesión, quien trabaja en una cafetería (puede
ser externo) se registra eligiendo la cafetería. La cuenta no es de alumno: solo ve su
perfil con el aviso "En espera de aprobación" y no puede hacer pedidos hasta que el
encargado de esa cafetería la apruebe en **Personal**.

**Roles y permisos:** los roles de sistema son alumno (al registrarse), empleado,
encargado y administrador. El administrador puede crear más roles y, en **Roles**,
darles o quitarles permisos del catálogo (`pedidos.atender`, `pagos.validar`,
`catalogo.gestionar`, `estacion.propia`, `personal.gestionar`, `cafeteria.configurar`,
`reporte.ver`, `admin.gestionar`); el servidor revisa el permiso en cada operación.
Después de publicar el conector por primera vez con permisos, corre una vez
`firebase dataconnect:execute dataconnect/permisos.gql SembrarPermisos --project <proyecto>`.
El primer administrador se nombra una sola vez desde la consola de SQL Connect con
la mutación `AsignarRol` (`rol: "admin"`). Después, desde la app, el administrador
crea cafeterías y asigna roles, y cada encargado da de alta a sus empleados con el
correo con el que se registraron (ver `docs/integracion-nube.md`).

**Archivos en Supabase (sin plan Blaze):** en el proyecto de Supabase agrega Firebase
como proveedor externo (Authentication > Third-party Auth, proyecto `agilu-a232a`),
ejecuta `supabase/almacenamiento.sql` en el editor SQL y compila con
`--dart-define=SUPABASE_URL=... --dart-define=SUPABASE_KEY=...`. Sin esos valores,
comprobantes y fotos siguen usando las Cloud Functions.

**Avisos push y puntos rojos:** los puntos rojos de la navegación (pagos por validar,
pedidos en espera, solicitudes, pedidos listos y avisos sin leer) funcionan siempre. Los
push los envía la Edge Function `avisar` de Supabase: en Supabase guarda el secreto
`FIREBASE_SERVICE_ACCOUNT` (JSON de una cuenta de servicio de Firebase) y publica la
función con `npx supabase functions deploy avisar --no-verify-jwt --project-ref <ref>`.

**Contra el proyecto real:** `flutter run`. Antes hay que publicar el backend:
```bash
firebase deploy --only dataconnect,functions,storage,firestore:rules
```

**Sin Firebase:** cambia `AppConfig.usarFirebase` a `false` en
`lib/core/app_config.dart`; la app usa datos de ejemplo.

## Publicar una versión y actualización automática

La app instalada revisa al abrirse el último release de GitHub y, si es más nuevo,
ofrece descargarlo (también en *Mi cuenta → Buscar actualizaciones*). Comprueba la
suma SHA-256 publicada junto al APK y abre el instalador de Android, que pide
confirmar; una app fuera de la Play Store no puede instalarse sola.

**Llave de firma (una sola vez).** Todas las versiones deben firmarse con la misma
llave o Android rechaza la actualización. Créala fuera del repositorio y guárdala
junto con su contraseña en un lugar seguro; si se pierde, nadie podrá actualizar:

```bash
keytool -genkeypair -v -keystore ~/agilu-release.jks -alias agilu -keyalg RSA -keysize 4096 -validity 10000
```

Para compilar firmado en tu computadora crea `android/key.properties` (no se
versiona) con `storeFile`, `storePassword`, `keyAlias` y `keyPassword`. Sin ese
archivo el release se firma con la llave de depuración y no se puede instalar encima
de una versión publicada.

**Secretos de GitHub** (Settings → Secrets and variables → Actions):
`ANDROID_KEYSTORE_BASE64` (la llave en base64), `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `FIREBASE_OPTIONS_DART` y
`GOOGLE_SERVICES_JSON` (los dos archivos de Firebase en base64). Variables:
`SUPABASE_URL` y `SUPABASE_KEY` (valores públicos).

**Publicar:** sube `version:` en `pubspec.yaml` (por ejemplo `1.2.0+3`), escribe las
novedades en `release-notes/v1.2.0.md`, fusiona a `main` y sube la etiqueta:

```bash
git tag v1.2.0 && git push origin v1.2.0
```

El workflow `Release` compila, verifica que no esté firmado con la llave de
depuración, calcula el SHA-256 y publica el release con `AgilU-1.2.0.apk` y
`AgilU-1.2.0.apk.sha256`.
Para reemplazar un release existente, incrementa el número de compilación de
`pubspec.yaml`, actualiza sus notas y mueve la etiqueta con `git tag -f vX.Y.Z`;
al subirla con `git push --force origin vX.Y.Z`, el workflow reemplaza los dos
assets y las notas del release.

## Google Play

El paquete es `com.tonacode.agilu`. Hay dos modos de compilación (*flavors*):

- `github` (el de siempre, también sin `--flavor`): APK de los releases de GitHub, que se
  actualiza solo desde ahí.
- `play`: paquete `.aab` para Google Play, **sin** el actualizador ni el permiso para
  instalar APK, porque la política de Play no permite que una app se actualice por otro
  medio.

El workflow `Release` compila los dos al subir una etiqueta: el APK va al release y el
`.aab` queda como artefacto del workflow (*Summary → Artifacts*) para subirlo a la
consola de Play. En Firebase la app Android `com.tonacode.agilu` ya está registrada; los
secretos `GOOGLE_SERVICES_JSON` y `FIREBASE_OPTIONS_DART` deben traer su configuración.

## Aviso de privacidad y términos

`sitio/` tiene el aviso de privacidad, los términos y condiciones y la página para
eliminar la cuenta. El workflow `Páginas` los publica en GitHub Pages
(`https://diegue83.github.io/AgilU/`) cuando cambian en `main`, y se niega a publicar si
queda algún dato por llenar (`[[...]]`). Son las ligas que pide Google Play (política
de privacidad y eliminación de cuenta) y las que abre la app: al crear la cuenta hay
que aceptar los términos y el aviso, y en *Mi cuenta* están las dos ligas.

## Estructura

```
lib/
├── core/                 Configuración, rutas, tema, reglas de horario, QR, errores
├── data/
│   ├── models/           Producto, Pedido, Ticket, Cafeteria, Estacion, Perfil, Reporte…
│   └── repositories/     Interfaz + implementación SQL Connect/Functions + Mock por cada área
├── dataconnect_generated/ SDK generado de SQL Connect (no se edita a mano)
├── ui/                   Una carpeta por pantalla: *_view.dart + *_view_model.dart
│   ├── auth/ menu/ cart/ pedido/ reporte/
│   └── encargado/        panel/ pagos/ productos/ estaciones/ cafeteria/
├── app.dart              MaterialApp y rutas
└── main.dart             Inyección de dependencias (Provider)
dataconnect/              Esquema, conector `agilu` (queries.gql, mutations.gql) y datos de prueba
functions/                Cloud Functions: fotos, comprobantes, cancelaciones, avisos, cierre del día
test/                     Pruebas unitarias y de interfaz
test_dataconnect/         Pruebas de permisos contra los emuladores
integration_test/         Prueba de integración con plugins reales
docs/                     Integración con la nube, pruebas, dependencias, evidencias
```

## Servicios en la nube

Qué servicio se usa, para qué, qué datos recibe, cómo se configura y quién puede
acceder: [`docs/integracion-nube.md`](docs/integracion-nube.md).

## Seguridad

Controles de autenticación, autorización, validación en servidor, permisos de
recursos, comunicación segura y manejo de secretos: [`SECURITY.md`](SECURITY.md).

## Pruebas

```bash
flutter test
node --test functions/avisos.test.js functions/recordatorios.test.js
node --experimental-strip-types --test supabase/functions/avisar/reglas.test.ts
cd test_dataconnect && npm install && npm test
```
Detalle de lo que cubren y últimos resultados: [`docs/pruebas.md`](docs/pruebas.md).
Dependencias y revisión de alertas: [`docs/dependencias.md`](docs/dependencias.md).

## Flujo de trabajo
- `main`: versión estable; de aquí salen los releases (etiquetas `vX.Y.Z`).
- `develop`: integración de lo terminado en el sprint.
- `feature/<nombre>`: una rama por historia o tarea, que sale de `develop`.

Cada funcionalidad entra a `develop` por pull request con la revisión aprobada de
otro integrante (la plantilla del PR trae la lista de revisión) y CI en verde. Al
cerrar el sprint, `develop` se une a `main` con otro pull request y se publica la
versión. GitHub Actions corre análisis y pruebas en cada push y pull request.
Las pruebas con usuarios se registran en `docs/pruebas-usuarios.md`.
