# Seguridad de ÁgilU

## Reportar un problema

Si encuentras una vulnerabilidad o una credencial publicada, **no abras un issue
público** ni copies el valor. Avisa en privado al equipo (Juan Diego Juárez Cruz,
responsable de Firebase/backend) y al docente, indicando solo el archivo, la línea
o el commit donde está.

## Secretos y configuración

| Archivo / valor | ¿Es secreto? | Cómo se maneja |
| --- | --- | --- |
| `lib/firebase_options.dart`, `google-services.json`, `GoogleService-Info.plist` | No son secretos (identifican el proyecto de Firebase y la API key pública del cliente), pero son configuración local | Están en `.gitignore`. Cada integrante los genera con `flutterfire configure`. Para CI se usa `tool/firebase_options.ejemplo.dart` con valores ficticios. |
| Cuentas de servicio / llaves privadas (`*-adminsdk-*.json`, `*.pem`, `*.jks`) | **Sí** | Nunca se versionan (`.gitignore`). Las Cloud Functions usan las credenciales por defecto del proyecto, no archivos de llave. |
| Datos bancarios de la cafetería (banco, CLABE, titular) | No; son datos de cobro que se muestran al alumno | Viven en la base, no en el código. En `dataconnect/seed_data.gql` son ficticios. |
| URLs de fotos y comprobantes (`firebasestorage…?token=`) | El token de descarga **sí es sensible** para comprobantes | Solo los genera la Cloud Function y solo se guardan en la base. Un comprobante solo lo leen el alumno dueño y el encargado de esa cafetería. |

Revisión del historial: el 2026-11-10 se revisaron todos los commits buscando
llaves de API, llaves privadas, tokens de GitHub/Stripe/Slack y archivos de
configuración de Firebase. No se encontraron credenciales.

## Controles implementados

- **Autenticación**: Firebase Authentication (correo y contraseña). Toda
  operación de SQL Connect exige sesión (`@auth(level: USER)` o una expresión
  más estricta). Las de consola (`AsignarRol`, `CrearCafeteria`…) son
  `NO_ACCESS` (solo Admin SDK); sirven para nombrar al primer administrador.
- **Autorización por objeto**: cada consulta y mutación filtra con `auth.uid`;
  nunca se recibe el id del usuario como variable. Un alumno solo ve su perfil,
  sus pedidos, sus avisos y su ticket; un encargado solo administra su
  cafetería y el reporte solo trae totales de su cafetería.
- **Permisos por rol**: cada operación del personal exige un permiso del catálogo
  (`RolPermiso`) en el rol de quien llama, no el nombre del rol. Solo quien tiene
  `admin.gestionar` crea roles y cambia permisos; el rol alumno no lleva permisos, el
  rol admin no puede perder `admin.gestionar` y los roles de sistema no se borran.
- **Datos personales**: el usuario ve y corrige su nombre y teléfono en *Mi cuenta*
  (validados también en el servidor) y puede eliminar su cuenta; la baja borra sus
  datos personales y deja sus pedidos anónimos.
- **Avisos push** (`supabase/functions/avisar`): la función rechaza llamadas sin un
  token válido de Firebase del proyecto. Antes de avisar comprueba en SQL Connect que
  quien llama puede hacerlo (dueño del pedido, encargado o empleado de esa cafetería)
  y que el pedido esté en el estado del aviso, así nadie puede mandar avisos falsos.
  La cuenta de servicio que usa para SQL Connect y FCM vive solo como secreto de
  Supabase. Los tokens de dispositivo inválidos se borran.
- **Cobro por estación**: cada pedido es de una sola estación (el servidor rechaza
  pedidos que mezclan estaciones) y se paga a la cuenta de esa estación, o a la de la
  cafetería si no tiene. Quien tiene `pagos.validar` y una estación asignada solo ve y
  valida los pagos de esa estación; sin estación asignada, los de toda su cafetería.
  Los datos de cobro de una estación solo los cambia quien tiene `catalogo.gestionar`.
- **Pago al recoger y adeudos**: el servidor calcula la confianza (0 a 100) con los
  pedidos sin recoger y solo acepta un pedido a pagar al recoger con 100 puntos y sin
  otro pendiente de pago. Ese pedido cuenta como adeudo desde que se pide; entregarlo
  con el código registra el cobro. Si no se recoge, solo el encargado de esa cafetería
  puede registrar que se pagó (`CobrarAdeudo`).
- **Estación del empleado**: el encargado asigna a cada empleado una estación de su
  propia cafetería (`AsignarEstacion`). Con ella el empleado puede activarla o
  desactivarla, cambiar la disponibilidad, editar, poner foto y dar de alta productos
  solo en esa estación; no puede renombrarla, borrarla, mover productos a otra
  estación, eliminarlos ni publicar ofertas. Al dejar de ser empleado pierde la estación.
- **Actualizaciones de la app**: el APK se firma con una llave de release que vive
  solo en los secretos de GitHub y en poder del equipo (nunca en el repositorio).
  La app solo acepta releases publicados de este repositorio, descarga desde
  `github.com/<repo>/releases/download/`, comprueba el SHA-256 publicado antes de
  abrir el instalador y Android rechaza cualquier APK firmado con otra llave. La app
  no usa token de GitHub; solo lee el release público.
- **Aviso de privacidad y términos**: `sitio/privacidad.html` describe qué datos se
  tratan, para qué, con qué proveedores (Firebase y Supabase, con servidores fuera de
  México) y cómo ejercer los derechos ARCO; `sitio/eliminar-cuenta.html` explica qué se
  borra y qué se conserva sin identificación. El registro exige aceptar ambos.
- **Solicitudes de trabajo**: quien se registra como empleado queda sin rol y con una
  solicitud; el servidor le impide hacer pedidos y solo el encargado de esa cafetería
  la aprueba (pasa a empleado) o la rechaza. La única consulta sin sesión expone
  nombres de cafeterías activas, sin horarios ni datos de cobro.
- **Roles y personal** (`dataconnect/agilu/personal.gql`): el rol se lee de la
  base en cada operación, nunca de la app. El administrador crea cafeterías y
  asigna roles, pero no puede cambiar el suyo. El encargado solo da de alta
  como empleado a cuentas de alumno de su propia cafetería y solo quita
  empleados. El empleado atiende y entrega pedidos, sin acceso a pagos, menú,
  personal ni ajustes. Encargado y empleado exigen una cafetería activa.
- **Validación en el servidor**: precios, total, folio, horario, anticipación,
  capacidad por franja, disponibilidad y bloqueo por pedidos no recogidos se
  calculan o validan en `CrearPedido` (SQL dentro de la base), no en la app.
  Las fotos y comprobantes se validan por tipo (firma de bytes) y tamaño en las
  Cloud Functions.
- **Archivos en Supabase Storage** (`supabase/almacenamiento.sql`): Supabase solo
  acepta tokens del proyecto de Firebase `agilu-a232a`, y las políticas exigen ese
  token en cada operación. Cada usuario sube solo a su carpeta `<uid>/`, no hay
  permisos para reemplazar ni borrar, los comprobantes no se pueden listar (solo
  descargar por su ruta, que lleva 128 bits aleatorios) y el bucket limita a 1 MB y
  JPG/PNG. La URL y la llave publicable de Supabase no son secretas; nunca se usa la
  llave de servicio en la app.
- **Mínimo privilegio en recursos**: las reglas de Storage niegan todo acceso
  directo; Firestore ya no se usa y sus reglas niegan todo.
- **Comunicación segura**: HTTPS/TLS 1.3 con Firebase; en Android no se permite
  tráfico en claro y se fijan las raíces de Google Trust Services
  (`android/app/src/main/res/xml/network_security_config.xml`, expira 2027-11-01).
  En debug solo se permite HTTP hacia el emulador local.
- **Errores sin datos sensibles**: la app muestra mensajes en español para el
  usuario (`lib/core/errores.dart` solo deja pasar los mensajes de `@check`);
  las funciones registran el detalle en sus logs y responden un error genérico.
- **Entrega**: el PIN de 4 dígitos solo lo ve el alumno; tras 5 intentos fallidos
  el pedido se bloquea para entrega por código.

## Pendientes conocidos

- Activar App Check para que solo la app oficial llame a SQL Connect y a las funciones.
- Restringir la API key del cliente por paquete/huella en Google Cloud Console.
- Ejecutar `npm audit` y `flutter pub outdated` con red (ver `docs/dependencias.md`).
