# Manual de usuario de VenB

VenB (Vivir en Bici) sirve para seguir tu entrenamiento de ciclismo, tus bicis, tus brevets y tu calendario. Funciona en tu ordenador: se abre en el navegador y tus datos no salen de él. Solo es accesible desde ese equipo, salvo que permitas el acceso desde el móvil o la tablet en tu red de casa (ver [Usar VenB desde el móvil o la tablet](#usar-venb-desde-el-movil-o-la-tablet)).

Tus actividades pueden llegar de dos formas, que se pueden combinar: desde Garmin Connect, que tiene su propio capítulo ([Importar tus datos de Garmin](garmin.md)), o subiendo ficheros GPX, FIT o TCX de cualquier dispositivo o aplicación (ver [Importar actividades de ficheros](#importar-actividades-de-ficheros)). Si no usas Garmin, desmarca **Usar Garmin Connect** en Ajustes.

El menú, siempre visible en la parte superior, tiene siete apartados: **Inicio**, **Análisis** (con Gráficas, Histórico, Importar, Bicis e Informes; **Gráficas** es la propia página Análisis), **Brevets**, **Planificador**, **Calendario**, **Ajustes** y **Ayuda** (con Manual de usuario y Acerca de). Las páginas de Análisis y Ayuda se abren al pasar el ratón por su nombre o con la flecha ▾ que tienen al lado; en el móvil y en pantallas estrechas, el menú se pliega en el botón **☰ Menú**, que lo despliega con todas las páginas a la vista. La página Análisis tiene además, arriba, una tarjeta para cada una de sus páginas y para Brevets.

En Histórico, Brevets, Calendario e Informes, cada bloque se pliega y despliega con el triángulo de su título; VenB recuerda en cada navegador cuáles dejaste plegados, y un enlace o una tarjeta que lleve a un bloque plegado lo abre.

*Las capturas de pantalla de este manual pueden ser de una versión anterior: la pantalla actual puede diferir en algún detalle.*

## Antes de instalar: Python

VenB está escrito en Python y necesita **Python 3.10 o posterior** en el ordenador. Python es libre y gratuito, y solo se instala una vez: las versiones nuevas de VenB lo siguen usando. El instalador de VenB comprueba si está y, si falta o es antiguo, avisa y ayuda a instalarlo: en Windows ofrece instalar Python en ese momento (responde `S` y sigue solo; si no puede, abre la página de descarga) y en Linux muestra la orden exacta para tu distribución. Si prefieres hacerlo a mano, sigue estos pasos.

### Comprobar si ya lo tienes

- **Windows**: pulsa la tecla Windows, escribe `cmd` y pulsa Intro. En la ventana negra escribe `py --version` y pulsa Intro.
- **Linux**: abre una terminal y escribe `python3 --version`.

Si responde `Python 3.10` o un número mayor (por ejemplo, `Python 3.15.2`), ya lo tienes: pasa a [Primeros pasos](#primeros-pasos). Si dice que no reconoce la orden, o la versión es menor, sigue leyendo.

### Windows

1. Entra en [https://www.python.org/downloads/](https://www.python.org/downloads/) y pulsa el botón **Download Python** de la versión más reciente. Descárgalo solo de esa web oficial.
2. Abre el fichero descargado. Según la versión, será el **instalador de Python** o el **Python install manager** (administrador de instalaciones). Los dos sirven.
3. Con el **instalador de Python**, antes de nada marca abajo la casilla **Add python.exe to PATH** y pulsa **Install Now**. Si al final aparece **Disable path length limit**, púlsalo también.
4. Con el **Python install manager**, acepta lo que propone. Si pregunta si quieres instalar ya la última versión de Python, responde que sí (`Y` e Intro).
5. Cierra todas las ventanas de `cmd` abiertas, abre una nueva y comprueba la versión con `py --version`.

### Linux

Casi todas las distribuciones traen Python 3. Aun así, conviene asegurarse de que están el módulo para crear entornos (`venv`), `pip` y `curl`, que el instalador de VenB usa para descargar sus componentes. En una terminal, según tu distribución:

| Distribución | Orden |
|---|---|
| Ubuntu, Linux Mint, Debian | `sudo apt install python3 python3-venv python3-pip curl` |
| Fedora | `sudo dnf install python3 python3-pip curl` |
| openSUSE | `sudo zypper install python3 python3-pip curl` |
| Arch, Manjaro | `sudo pacman -S python python-pip curl` |

Te pedirá tu contraseña. Si tu distribución es antigua y trae una versión de Python menor que la 3.10 (por ejemplo, Ubuntu 20.04), lo más sencillo es actualizar la distribución.


### Si algo falla

- **Windows dice que falta Python aunque lo has instalado.** Seguramente no se marcó **Add python.exe to PATH**. Vuelve a abrir el instalador de Python, elige **Modify**, pulsa **Next**, marca **Add Python to environment variables** y pulsa **Install**. Después, cierra y vuelve a abrir la ventana.
- **Al escribir `python` se abre la Microsoft Store.** Windows trae un acceso directo que suplanta a Python. Desactívalo en **Configuración → Aplicaciones → Configuración avanzada de aplicaciones → Alias de ejecución de aplicaciones**, apagando los de `python.exe` y `python3.exe`.
- **En Linux, el instalador de VenB falla al crear el entorno.** Instala los paquetes de la tabla anterior (sobre todo `python3-venv` y `curl`) y repítelo.
- **La versión es menor que la 3.10.** Instala la más reciente desde python.org (Windows) o actualiza la distribución (Linux).

## Primeros pasos

1. Comprueba que tienes Python (ver [Antes de instalar: Python](#antes-de-instalar-python)) y descomprime el ZIP donde quieras (en Windows: botón derecho sobre el ZIP > **Extraer todo**). Después, en la carpeta extraída, haz doble clic en **INSTALAR-EN-WINDOWS** (Windows) o ejecuta `bash instalar-en-linux.sh` en una terminal abierta en ella (Linux). Hace falta conexión a internet. La primera vez, el instalador propone instalar VenB en `Documentos\VenB` (Windows) o `~/VenB` (Linux): pulsa Intro para aceptar o escribe otra carpeta. Allí quedan el programa y, a su lado, `VenB-datos`, con tus datos.
2. Ábrela con su icono. Se abre una terminal, que debe seguir abierta, y el navegador.
3. En **Ajustes**, indica el mes en que empieza tu temporada (de septiembre a abril; por defecto, noviembre).
4. En **Análisis → Bicis**, da de alta tus bicis.
5. Vuelve a **Ajustes** y elige a qué bici se asignan los kilómetros de rodillo.
6. Incorpora tus actividades: [desde Garmin](garmin.md) o [subiendo ficheros](#importar-actividades-de-ficheros). Sin ellas, Bicis, Brevets y Calendario funcionan, pero Inicio y Análisis quedan casi vacíos.

Para cerrar VenB, usa el botón **Cerrar VenB** o pulsa Ctrl+C en la terminal.

## Inicio

Resume lo que necesitas saber hoy:

- **Avisos:** datos de Garmin atrasados, peso sin anotar, fechas clave próximas, meses por cerrar y sesiones con un sensor sin datos (ver [Sensores sin datos](#sensores-sin-datos)). Sus umbrales se cambian en Ajustes. La **×** cierra un aviso para siempre; si vuelve a darse la situación otro día u otro mes, aparece un aviso nuevo. El del cierre del mes enlaza con la página Bicis.
- **Tu estado:** forma, fatiga y frescura, horas de la semana, km de bici del mes, sueño, VFC, FC en reposo, mejor potencia de 20 minutos de los últimos 30 días y peso.
- **Forma y fatiga** de los últimos 3 meses.
- **Últimas actividades:** las 5 más recientes y, en el desplegable, las 20 anteriores. VenB trae lo nuevo de Garmin Connect al abrirse y cada pocas horas; **Traer lo nuevo de Garmin** lo hace en el momento (ver [Abrir VenB](garmin.md#4-abrir-venb)). Un asterisco junto al TSS indica que está estimado por duración. Con **✎** cambias el nombre de una actividad (ver [Histórico](#historico)).
- **Últimos informes semanales y Últimas notas:** el enlace al PDF del último [informe semanal](#informes) y **Seguir leyendo informes**; debajo, la nota más reciente de tu diario (los primeros renglones; **Seguir leyendo…** lleva a las Notas del Diario) y **Escribir una nota**, para anotar sin salir de Inicio.
- **Próximos eventos** y el formulario para **anotar tu peso**. Lo que anotas a mano manda sobre el peso de Garmin de ese día. Si en Ajustes el peso viene de Garmin, también se envía a Garmin Connect (con la hora actual si es de hoy, o a las 12:00 si es de otro día).

## Análisis

Arriba, las tarjetas **Brevets**, **Histórico**, **Importar**, **Bicis** e **Informes** llevan a esas páginas, que también están en el submenú de Análisis. Debajo están las **Gráficas**; los botones de periodo eligen 3 meses, 6 meses, 1 año, 3 años o todo:

- **Entrenamiento:** forma y fatiga, frescura, horas de bici y mejor potencia de 20 minutos por mes.
- **Salud y peso:** sueño, VFC, FC en reposo y peso.

Las gráficas de todo tu historial (kilómetros por año, acumulados, por mes y salidas según su distancia) están en el [Histórico](#historico).

**Ver datos**, bajo cada gráfica, muestra sus valores en una tabla.

## Bicis

### Dar de alta una bici

Pulsa **Dar de alta una bici** e indica:

- **Nombre** y, si quieres, número de serie, platos y piñones.
- **Km iniciales:** lo que ya lleva la bici. Las piezas elegidas empiezan a contar desde esa cifra hasta que anotes su primer cambio.
- **Piezas que quieres seguir**, y otras separadas por comas.
- **Juegos de ruedas**, separados por comas, si usas más de uno. Sus kilómetros se anotan por separado y cada juego lleva sus cubiertas. Un juego ya creado no se puede quitar.

Para retirar una bici con historial, edítala y desmarca **En uso**: seguirá en las gráficas. Solo se puede borrar una bici sin historial.

### Anotar los kilómetros de cada mes

Los kilómetros de cada bici se guardan por meses. VenB te muestra los que registran las actividades, en exterior y en rodillo, y los propone en las casillas:

- **Bici de cada salida.** Las salidas con bici, la que indiques tú (en la lista de salidas del mes, debajo, o en la columna **Bici** del [Histórico](#historico)) o la que traigan de Garmin Connect (ver [Bicis de Garmin Connect](#bicis-de-garmin-connect)), suman sus km en la casilla de esa bici. Elige «Otra (no mía)» para BiciMAD o una bici alquilada o prestada: cuenta como entrenamiento, pero no suma km a tus bicis ni al total del mes. Las bicis retiradas también se pueden elegir, para salidas antiguas.
- **Rodillo.** Lo que no tenga bici asignada se propone en la bici del rodillo elegida en Ajustes. Si allí está marcada **En rodillo, esta bici manda sobre la de Garmin Connect** (lo está por defecto), las sesiones de rodillo van siempre a ella, porque Garmin suele ponerles su bici por defecto.
- **Salidas sin bici.** El cuadro incluye una **estimación sin confirmar**, en la proporción de los 3 meses anteriores con datos; **Sumar la estimación** la añade a las casillas vacías o que aún tienen la propuesta.

Lo propuesto no se guarda hasta que pulses **Guardar**. El cuadro muestra el total del mes, lo asignado y lo pendiente, y se actualiza al escribir. Corrige los km escribiéndolos o con los botones **−** y **+** de cada casilla: cambian de 5 en 5 km y avanzan solos si los mantienes pulsados. Puedes guardar aunque no cuadre con el total.

VenB te recuerda **cerrar el mes** entre los días indicados en Ajustes (por defecto, del 28 al 7 del mes siguiente). Un mes cerrado se puede editar, pero nunca cambia solo: si después asignas la bici de una de sus salidas, VenB te lo advierte y sus km guardados siguen igual hasta que los corrijas tú. Para cambiar de mes, usa **‹ Mes anterior** y **Mes siguiente ›**, encima del mes, o **Meses anteriores**, justo debajo: la lista de todos los meses registrados, con **Ver** para abrir cada uno. **Análisis > Informes** tiene también una tarjeta, **Cierres de mes**, que lleva a esa lista.

### Bicis de Garmin Connect

Si en Garmin Connect eliges la bici de cada actividad (su «Equipo»), VenB la aprovecha. En **Bicis de Garmin Connect**, al final de la página, aparecen tus bicis de Garmin con su número de actividades: elige a qué bici de VenB corresponde cada una (y con qué juego de ruedas, si tiene varios) y pulsa **Guardar**. VenB propone la correspondencia cuando los nombres se parecen. Desde entonces, sus actividades quedan asignadas a esa bici, también las antiguas.

- Una bici de Garmin **sin correspondencia** (por ejemplo, una que no está en VenB) deja sus actividades pendientes de asignar, como las que no tienen bici en Garmin.
- Lo que elijas en VenB para una actividad manda sobre Garmin. En el Histórico, «Según Garmin Connect» indica que la bici viene de Garmin; si quitas la tuya, vuelve la de Garmin.
- VenB vuelve a leer las bicis de Garmin una vez al día, al abrir la página Bicis, o cuando pulsas **Leer ahora de Garmin Connect**. Hace falta la cuenta de Garmin configurada en Ajustes.

### Anotar una pieza o una visita al mecánico

En **Anotar mecánico o pieza cambiada**, indica fecha, bici, quién hizo el trabajo, taller y coste. Después marca las piezas cambiadas o describe el trabajo en **Otra pieza o trabajo**.

Al marcar una pieza, su contador vuelve a cero en esa fecha. Cada bici muestra los kilómetros de sus piezas desde el último cambio, y **Historial de mecánico y piezas** permite editar o borrar lo anotado.

## Brevets

Aquí se registran las pruebas oficiales, aparte de tus actividades: un brevet no se distingue de una salida larga solo por los datos de Garmin. La página tiene cinco bloques plegables: Resumen, Kilómetros de brevet por temporada, Mejor tiempo por tipo de prueba, Registrar un brevet e Historial.

![Página Brevets: totales y kilómetros de brevet por temporada](img/brevets.jpg)

Para no escribir los datos a mano, VenB ofrece registrar las salidas en bici de 190 km o más que no están en la lista: **Inicio** pregunta por las de los últimos 60 días, y el **Histórico** tiene en todas el botón **Incluir en la lista de brevets**. El formulario se abre con la fecha, el nombre, el tiempo y la distancia homologable (la mayor de 200, 300, 400, 600, 1.000, 1.200… que no supere la grabada en más de un 5 %: 213 km → 200). Revisa el tipo, completa la homologación y los clubes y pulsa **Guardar**. VenB avisa y no guarda nada si la prueba ya está registrada (con la misma actividad, o con la misma fecha y distancia). Una prueba de varios días partida en etapas se registra desde la primera, con la distancia y el tiempo totales. Si fue una salida sin más, cierra el aviso de Inicio con la **×** o pulsa **No es prueba**.

La página **Salidas largas por clasificar** (enlace al principio de Brevets) reúne todas las salidas largas que no están en la lista, sin límite de fechas: cada una tiene **Sí, es una prueba** (abre el formulario) y **No es prueba** (no vuelve a salir), y arriba **Marcar todas como no pruebas**, útil si tu historial tiene muchas salidas largas que no fueron pruebas. Abajo, en **Marcadas como no prueba**, se recupera una marcada por error. Si quedan salidas anteriores sin clasificar, Inicio lo dice en un solo aviso. Al importar ficheros, VenB pregunta al terminar por cada salida larga importada. La distancia y los días se cambian en **Ajustes**.

También puedes registrar una prueba a mano en el bloque **Registrar un brevet**, que empieza plegado. Una prueba registrada así no queda enlazada con ninguna actividad: si la ruta está grabada (también una SB o una SR de varios días), promuévela desde el Histórico o desde Salidas largas por clasificar, una vez por etapa, en lugar de crearla a mano, o sus kilómetros se contarán dos veces. El formulario es para las pruebas que no se grabaron y para los km que faltan sin GPS. Los campos son:

- **Tipo:** BRM (brevet), SB (superbrevet, de 1.200 km o más), SR (Super Randonnée), Flecha u Otro.
- **Fecha** y **distancia**, obligatorias, junto con el **nombre**.
- **Tiempo**, en formato H:MM. Puede superar las 24 horas.
- **Homologación.** Las pruebas sin número aparecen como pendientes.
- **Club organizador** y **club de inscripción**.
- **R5000** y **R10000**, para marcar las pruebas que cuentan para esos reconocimientos.

Una prueba grabada en una sola actividad se registra con la fecha de salida y su tiempo total. Si está **partida en varias actividades** (una de varios días, o una que se cortó), registra una fila por actividad con sus km y su tiempo reales y el tipo de la prueba entera, y llámalas igual con el número de etapa al final: «PBP2019_Etapa01», «PBP2019_Etapa02»… Si faltan kilómetros porque no se grabaron, añade otra fila con el resto y el nombre terminado en «_SinGPS». Así los km son los reales y no se cuentan dos veces. En el resumen, el número de pruebas, los tramos por distancia, el R5000 y el R10000 cuentan cada prueba una sola vez, aunque tenga varias etapas.

La página muestra además los totales, los kilómetros por temporada, el mejor tiempo por tipo de prueba (cada distancia de BRM, las SR, cada superbrevet y las Flechas; las pruebas por etapas, con su tiempo total de la primera salida a la última llegada) y el historial, en una caja que se desplaza por dentro, con los botones **Editar** y **Borrar** en cada fila. El nombre de cada prueba (↗) abre en Garmin Connect su actividad: la enlazada o, si no la hay, la salida en bici de distancia más parecida de ese día, el anterior o el siguiente. El botón de la gráfica (📈), junto a **Editar**, abre el resumen de esa misma actividad sin salir de VenB, como en el Histórico: datos principales, perfil y recorrido (las actividades anteriores a la descarga de Garmin solo traen los datos, sin perfil).

## Histórico

Reúne todas tus actividades. Arriba, las tarjetas **Brevets**, **Planificador de rutas**, **Importar**, **Bicis** e **Informes** llevan a esas páginas. Debajo hay tres bloques de gráficas que se pliegan y despliegan con su triángulo (VenB recuerda en cada navegador cuáles dejaste abiertos):

- **Kilómetros de bici por temporada:** la gráfica y la tabla con las salidas, los km, las horas, el desnivel y la salida más larga de cada temporada. Al pulsar una, la lista muestra sus salidas.
- **Todo tu histórico:** kilómetros acumulados en la temporada (la actual frente a la anterior y, en gris, las tres previas) y salidas según su distancia.
- **Kilómetros por mes:** cuanto más oscuro, más kilómetros.

Todas las cuentas anuales de VenB (Histórico, Brevets y Bicis) van **por temporadas**, que empiezan el mes elegido en Ajustes. Cada temporada lleva el año en que se disputa: con inicio en noviembre (el de las brevets), del 01/11/2026 al 31/10/2027 es la temporada 2027; con inicio en abril, la temporada 2026 va del 01/04/2026 al 31/03/2027; con enero, coincide con el año natural. Al cambiar el mes se recalcula todo el historial: VenB no guarda los totales, los calcula cada vez desde tus actividades. El filtro **Año** de Brevets sigue siendo el año natural.

Debajo está la lista de **Actividades**, también plegable (al filtrar o pulsar una temporada se abre sola), que puedes filtrar por título, temporada, tipo y kilómetros mínimos. Si dos grabaciones de bici se solapan, se conserva la más larga. El título de las actividades que vienen de Garmin (de más de 7 km, o de los que pongas en Ajustes; 0 = todas; marcado con ↗) abre la actividad en Garmin Connect en una pestaña nueva; el enlace depende de que la actividad tenga número de Garmin, no de que la conexión con Garmin esté activada, así que también aparece en las del historial exportado de Garmin. Las subidas a mano no lo tienen: llevan la etiqueta **Fichero** y el botón **Borrar**, que la quita de VenB junto con su fichero.

El botón de la última columna (un pequeño perfil) abre una ventana con el **resumen de la actividad**: distancia, tiempo en movimiento y total, velocidad media (o ritmo, si es a pie), desnivel, altitud mínima y máxima, frecuencia cardiaca, potencia, TSS, calorías y bici, según lo que haya grabado, con el perfil altimétrico y el recorrido. Al abrirse, el recorrido se dibuja solo: un punto avanza por el mapa dejando el track dibujado, el perfil se sombrea hasta él y debajo se ven los km, la altitud y el desnivel acumulado. Al pasar el ratón o el dedo por el perfil, la animación se para y se ven la distancia, la altitud y el desnivel acumulado de ese punto, y su posición en el recorrido; **▶ Repetir** la vuelve a empezar. El perfil sale del recorrido descargado de Garmin o del fichero subido a mano; las actividades anteriores a la primera descarga de Garmin (las del historial exportado) solo traen el resumen.

En la columna **Bici** de las salidas en bici puedes elegir con qué bici las hiciste (ver [Anotar los kilómetros de cada mes](#anotar-los-kilometros-de-cada-mes)); se guarda al momento. «Según Garmin Connect» indica que la bici viene de Garmin.

Las salidas en bici de 190 km o más tienen, en la última columna, el botón **Incluir en la lista de brevets** (ver [Brevets](#brevets)) o la etiqueta **En la lista**, si ya corresponden a una prueba registrada o son una etapa suya.

Para cambiar el nombre de una actividad, pulsa ✎ junto a su título, aquí o en las últimas actividades de Inicio. En las de Garmin, el nombre cambia en Garmin Connect, con la sesión de garmindb, y en todo lo sincronizado con Garmin; hace falta conexión a internet. En las subidas a mano, y en todas si Garmin Connect está desactivado en Ajustes, cambia solo en VenB.

## Importar actividades de ficheros

En **Análisis → Importar** subes actividades grabadas con cualquier dispositivo o aplicación, sin pasar por Garmin Connect: ficheros **GPX**, **FIT** o **TCX** (también comprimidos en `.gz`), muchos a la vez.

1. Elige los ficheros y pulsa **Leer los ficheros**.
2. Revisa la tabla: fecha, título (editable), tipo de actividad, km, horas, desnivel, FC y potencia media. **Ciclismo en sala** y **Ciclismo virtual** son rodillo. Elige la bici de cada salida, o de todas a la vez con **Bici para todas las de bici**.
3. Una actividad que coincide en el tiempo con otra que ya está en VenB, de Garmin o subida antes, aparece desmarcada y en rojo para no duplicarla. Los ficheros que no se pueden leer, como un track planificado sin horas, aparecen con su motivo.
4. Pulsa **Importar las marcadas**, o **Descartar y volver**.

De cada fichero salen la fecha y la hora (las de tu ordenador), la distancia, el tiempo en movimiento y el total, el desnivel (con la altura suavizada y sin contar oscilaciones de menos de 3 m) y, si los trae, la frecuencia cardiaca y la potencia (media, máxima, normalizada y mejor de 20 minutos). Un FIT aporta los totales del propio dispositivo. Las actividades importadas cuentan en todo VenB como las de Garmin; su TSS se estima por duración, salvo que el FIT lo traiga. El fichero original se guarda en `VenB-datos/actividades/`.

Si una actividad es de un mes que ya cerraste en Bicis, sus km no se suman solos: al terminar, VenB te ofrece un botón para sumarlos a esa bici en ese mes.

## Calendario

![Página Calendario, con las pruebas de Randonneurs en España](img/calendario.jpg)

- **Calendarios:** arriba, un interruptor de color por calendario: Randonneurs en España (verde), tu Google Calendar si lo has añadido en Ajustes (azul), tu calendario de VenB (rojo) y las fechas clave (naranja). Pulsa uno para mostrar u ocultar sus eventos; VenB lo recuerda. Cada evento lleva un punto del color de su calendario.
- **Calendario de pruebas:** las pruebas del calendario público de Randonneurs en España y de tu Google Calendar aparecen junto a las tuyas, con una etiqueta de origen, y no se cambian desde VenB. En cada una, **Copiar** la pasa a tu calendario de VenB y abre su ficha; **Ocultar** la quita de la lista si no te interesa. Las ocultas están al final, en **Ocultos**, con **Mostrar de nuevo**. Cada mes es un bloque plegable (los tres primeros, abiertos).
- **Tu calendario de VenB:** sus eventos se añaden en **Añadir un evento o una fecha clave** (fecha, nombre y notas) o copiando una prueba. El nombre abre su ficha, donde puedes cambiar la fecha, el nombre y las notas, adjuntar el **track** (GPX) y la **hoja de ruta** de la prueba y prepararla en el Planificador: **Crear el plan** lo crea con esos ficheros, o puedes **enlazar** un plan que ya tengas. El plan muestra arriba el enlace a su prueba, y en el calendario la prueba lleva la etiqueta **Plan**. Los adjuntos se guardan en `VenB-datos/calendario/`. **Descargar en formato iCal** guarda tu calendario de VenB en un fichero `.ics` para importarlo en el móvil o en Google Calendar.
- **Fechas clave:** algo que no quieres olvidar, como la apertura de una inscripción. VenB te avisa en Inicio los días previos que indiques.

## Informes

Reúne tu diario y tus informes. Arriba, tres tarjetas llevan a cada sección; cada una se pliega y despliega con el triángulo de su título, y VenB recuerda en ese navegador las que dejaste plegadas.

- **Escribir una nota** y **Notas del Diario:** un sitio opcional para escribir lo que quieras sobre tus sesiones, tus sensaciones o tus rutas: fecha y texto libre. Puedes editar y borrar cada nota. Si no escribes nada, no cambia ningún cálculo. La última nota aparece también en Inicio, donde puedes escribir otra. Se guarda en `VenB-datos/datos/diario.csv`.
- **Informes:** cada lunes, VenB prepara el informe de la semana anterior (de lunes a domingo) en PDF, en tres partes: primero, el **resumen de actividades** (horas, km y salidas de bici frente a la semana anterior y a la media de cuatro semanas; forma, fatiga y frescura —CTL, ATL y TSB—; TSS; sueño, FC en reposo y VFC si tu reloj los registra); después, las **gráficas** de carga y de horas por semana; y por último, las **notas del Diario** que tengan fecha de esa semana. Se hace al abrir VenB (si se está descargando de Garmin, espera a que termine, para que entren las actividades del domingo) y solo si has tenido actividades en las cuatro semanas anteriores. Si añades actividades o notas después, **Rehacer el informe de la última semana** lo prepara de nuevo. Cada informe se despliega con su título («Semana del … al …»), con el enlace al PDF, sus gráficas y sus notas, y se guarda en `VenB-datos/informes/AAAA-MM-DD_semanal/` (la fecha es la del domingo). Para que un resumen que escribes el lunes entre en el informe de la semana anterior, ponle la fecha del domingo.

- **Otros informes:** puedes guardar informes propios en una subcarpeta de `VenB-datos/informes/` cuyo nombre empiece por una fecha (`AAAA-MM-DD`): aparecen en la lista con sus PDF y sus gráficas SVG.

## Planificador

Calcula a qué hora pasarás por cada punto de una ruta y genera sus documentos. Necesita conexión a Internet (altitudes del terreno, mapas y datos de OpenStreetMap).

1. **Sube el track (GPX) y, si la tienes, la hoja de ruta.** Sin hoja, o si VenB no consigue leerla, el plan empieza con la salida y el final del track y añades los puntos a mano en la tabla de Previsión (paso 7). La hoja puede ser la del organizador de un brevet en PDF u ODT: tablas con columnas como LOCALIDADES, KM TOTAL, ABIERTO y CERRADO (también el impreso oficial del ACP, en inglés o en francés) o una lista de líneas del tipo «km LOCALIDAD abre cierra». El PDF debe tener texto: una imagen escaneada no se puede leer. Si VenB no reconoce la hoja, o para una ruta propia, usa una **hoja de cálculo sencilla** (XLSX, ODS o CSV) con tres columnas:

    | Control | Ubicación | km |
    |---|---|---|
    | Sí | Algete | 0 |
    |  | El Casar | 17 |
    | Sí | Tamajón | 66,7 |
    | Sí | Algete | 202,4 |

    En **Control** pon «Sí» o «X» en los controles (se numeran C1, C2…) o su identificador («C3», «CF»); déjala vacía en los demás puntos. El primer punto es la salida y el último, el final. Puede llevar una cuarta columna, **Cierre**, con la fecha y hora de cierre. La página tiene modelos para descargar en ODS, XLSX y CSV.

2. **Análisis.** VenB lee la hoja y el track y consulta las altitudes del terreno (modelo EU-DEM de 25 m, más fiable que la altitud del GPX; fuera de su cobertura, SRTM de 30 m). Si el GPX no trae altitudes, no importa: salen del terreno. Las altitudes se piden por Internet en lotes de unos 5 km, con una pausa de un segundo entre lotes (el servicio público no admite más): una ruta de 200 km tarda menos de un minuto, y un BRM 1000, unos 5 minutos. Mientras tanto, un reloj muestra el tiempo transcurrido, el lote en curso y lo que queda; la página se actualiza sola. Una ruta ya analizada sale al momento. Si el GPX trae waypoints de control («C1 ALGETE»…), los controles se colocan donde dicen; si no, los km de la hoja se ajustan a la distancia del GPX. Los ajustes se avisan arriba.
3. **Datos de la ruta:** el nombre y el subtítulo.

    **Planificación temporal.** Aquí decides cómo se temporiza la ruta: la **salida** (la fecha en formato DD/MM/AAAA o con el botón 📅, que abre un calendario de lunes a domingo, y la hora en dos desplegables, de 5 en 5 minutos), el **tipo de ruta**, la **distancia**, el **tiempo límite** y el **tiempo objetivo**. De la hoja del organizador salen la salida, el límite y las horas de cada control, que mandan sobre las calculadas (salvo el cierre del final de un brevet, ver abajo). El tipo de ruta decide la distancia que se puede elegir y el tiempo límite oficial, que VenB pone solo y no se cambia:

    - **Brevet (BRM):** eliges una distancia estándar (200, 300, 400, 600 o 1.000 km) y VenB pone su tiempo límite (13:30, 20, 27, 40 y 75 h) y calcula la apertura y el cierre de cada control con la tabla de Randonneurs Mondiaux: abren a 34 km/h hasta el km 200, 32 hasta el 400, 30 hasta el 600, 28 hasta el 1.000 y 26 después; cierran a 15 km/h hasta el km 600, 11,428 hasta el 1.000 y 13,333 del 1.000 al 1.300. Hasta el km 60 el cierre es a 20 km/h más una hora. El final cierra en el tiempo límite oficial, aunque la ruta sea algo más larga o la hoja del organizador diga otra cosa (VenB lo avisa arriba). VenB propone «Brevet» cuando la hoja trae la distancia oficial o las horas de los controles. Reglamentos: [Randonneurs Mondiaux](https://www.randonneursmondiaux.org/files/Rules_2019.pdf) y [Audax Club Parisien, reglas para organizadores de BRM](https://www.audax-club-parisien.com/wp-content/uploads/2026/02/Rules-for-organizer-2026.pdf) (en inglés).
    - **Super Brevet** (1.200 km o más, como la París-Brest-París): distancias de 1.200 a 2.000 km, con el tiempo del reglamento de RM: 90 h en 1.200 km (no es una errata que la velocidad mínima suba después del km 1.000: 75 h hasta el km 1.000 más 200 km a 13,333 km/h), 12 km/h de media de 1.300 a 1.899 km y 10 km/h desde 1.900 km. Apertura según la tabla de RM y cierres intermedios a la media mínima, salvo donde la hoja trae hora.
    - **Super Randonnée:** 600 km y 60 h; sin horas de control, el cierre de cada punto reparte el límite en proporción a la distancia.
    - **Recorrido libre:** la distancia es la del track y eliges el **tiempo deseado**; la columna «Objetivo» lo reparte en proporción a la distancia, para ver si vas por delante o por detrás.

    **Tiempo objetivo.** En las pruebas oficiales es opcional y, como mucho, el tiempo límite; en el recorrido libre es el tiempo deseado. Con él, VenB calcula la **velocidad media en movimiento** necesaria para cumplirlo: el tiempo objetivo menos las paradas y los descansos. Los cierres y los márgenes siguen siendo los oficiales. Si antes habías escrito la velocidad a mano, VenB pregunta antes de sustituirla. Si después cambias la velocidad, deja de seguir el objetivo, y VenB dice cuánto llegarías antes o después; **Ajustar la velocidad al tiempo objetivo** vuelve a calcularla. Con hora de salida, VenB indica también la llegada que da el objetivo. Avisa si la media (distancia / tiempo) queda por debajo de 12 km/h o por encima de 28 km/h: en bici, esos tiempos podrían no ser realistas, pero se pueden usar (por ejemplo, para planificar la ruta con otro medio de transporte). Los planes de versiones anteriores con un tiempo límite cambiado a mano pasan solos: si era menor que el oficial, es ahora su tiempo objetivo; si era mayor, se quita (VenB lo avisa en el plan).

    **Sin hora de salida o sin límite.** Dos casillas, arriba de la tarjeta, cambian la información de tiempo de los documentos:

    - **Sin hora de salida concreta:** los tiempos se cuentan desde la salida («+5:40»), también los cierres y los márgenes, y los días son de 24 h («Día 2»), sin fechas.
    - **Sin límite de tiempo:** los documentos llevan la hora de paso prevista por cada punto, sin cierres ni márgenes.
    - **Las dos:** los mapas y la infografía no llevan información de tiempo. La tabla de tiempos y la página interactiva cuentan el tiempo desde la salida.

    **Etapas.** En los brevets de 400 km o más, las SR, los Super Brevets y los recorridos libres, marca **Organizar la ruta en varias etapas** (hasta 7 días). Indica dónde duermes (hasta 6 paradas: el km, el lugar o 📍 para elegirlo en el mapa), el **descanso** de cada noche (ocio en el lugar de parada, alojamiento y desayuno; el **descanso diario** es el de partida y cada noche puede tener el suyo). Para llegar en un tiempo concreto, pon el tiempo objetivo: la velocidad se calcula descontando también los descansos. **Aplicar las etapas a los puntos** pone cada parada en la tabla de Previsión como punto de tipo «Dormir» con su descanso (o usa el punto que haya a menos de 1 km) y vuelve a calcular.

4. **Velocidad y paradas.** La velocidad es la **media en movimiento de toda la ruta**: en cada tramo varía con la pendiente y la fatiga, y las paradas y los descansos se suman aparte. Con ella y las paradas, VenB calcula cuándo pasas por cada punto (la hora o, sin hora de salida, el tiempo desde la salida). El tiempo límite no la cambia: si es baja, la Previsión marca en rojo los controles a los que llegas fuera de cierre; para calcularla a partir de un tiempo, usa el tiempo objetivo. La de partida es la que da la tabla por defecto en esta ruta; **Usar mi media reciente** pone la de tus salidas largas en exterior del último año. Escribe la parada de cada control y pulsa **Rellenar todas las paradas con este valor**, y cambia después las que quieras en la tabla, con su **tipo**: 🚩 Salida, ☕ Café, 🍽 Comida, 🛏 Dormir, 🚰 Agua, 🔀 Cruce, ⚠️ Peligro, ⭐ Punto de interés, 🏘️ Población, 🏞️ Panorámica, ⛰️ Puerto, 🏁 Llegada o ✳️ Otra. El icono del tipo aparece dentro de la caja del punto en la infografía, arriba a la derecha (con una leyenda de los tipos usados al pie), y en la página interactiva.
5. **El botón ?** explica el cálculo y permite cambiarlo: cada tramo tiene una velocidad según su pendiente media (ascenso del tramo / distancia), menos un porcentaje de fatiga por cada parte de la ruta recorrida. La velocidad media que escribes escala toda la tabla por igual. Todos los valores se pueden cambiar; **Valores por defecto** los recupera.
6. **Previsión.** Una tabla con todos los puntos: mapa, control, nombre, km, altitud, **desnivel acumulado** desde la salida (sumado sobre el perfil del track con las altitudes del terreno, suavizado y sin contar oscilaciones de menos de 3 m), pendiente del tramo, velocidad, parada, tipo de parada, llegada, cierre y margen. Llegada, cierre y margen se recalculan al momento cuando cambias las paradas, la salida o la velocidad. El margen es el tiempo que te queda hasta el cierre cuando reanudas la marcha, es decir, después de la parada que hayas puesto en ese punto. Si llegas más de 5 minutos tarde, el margen sale en rojo (con menos, suele ser cosa del redondeo), y ⚠ indica que llegas antes de que abra el control. Los cierres son solo de las pruebas oficiales: en un recorrido libre, la infografía, la tabla y la página interactiva dicen «11 min después del objetivo» en lugar de «fuera de cierre». La casilla **Mapa** decide qué puntos llevan caja en la infografía y se rotulan en los mapas (los controles se dibujan siempre). En la infografía, cada caja se coloca sola en el hueco del mapa que menos estorba: sin tapar el track ni los controles y unida a su punto con una línea. Si la ruta es circular, las cajas la rodean en el orden de la ruta (en el sentido de las agujas del reloj o al revés, según vaya), para que las líneas no se crucen. VenB procura que todas quepan en un solo mapa: si hace falta, reduce las cajas (hasta un 60 % de su tamaño). Solo si aun así no caben, divide la ruta en dos mapas, ida y vuelta, cortando en el punto más alejado de la salida, cada uno encuadrado en su parte.
7. **Cambiar los puntos.** En la misma tabla puedes completar la ruta con puntos de paso o de control: corregir el nombre o el km de un punto, marcar o desmarcar la casilla **Control**, quitar un punto (**Quitar**; **Recuperar** lo deshace) o añadir otro con **Añadir punto** (un café, una fuente, un puerto…). Con 📍, junto al km, eliges el punto exacto en un mapa: VenB toma el km del track más cercano al sitio donde pulsas (si la ruta pasa varias veces por allí, te deja elegir el paso) y, si el punto no tiene nombre, propone el de la localidad. Después pulsa **Actualizar los puntos**: VenB ordena los puntos por km, numera los controles desde C1 en la salida (o desde C0, si la hoja del organizador empieza así; los identificadores con letra, como CF, se conservan) y vuelve a calcular el desnivel y los tiempos en unos segundos, conservando las paradas y las horas de la hoja de los puntos que ya estaban. Los km son los de la hoja de ruta y se ajustan a la distancia del GPX. Los puntos cambiados mandan sobre la hoja; **Volver a los puntos de la hoja** los descarta. Si pulsas **Generar** con cambios sin actualizar, VenB te pregunta si quieres actualizarlos: si aceptas, los actualiza y después genera los documentos sin que tengas que volver a pulsar nada.
8. **Generar.** En el bloque plegable **Documentos**, elige los documentos, agrupados en tres apartados. **Mapas básicos:** tabla de tiempos (Excel), **Infografía - Plan de Ruta** (el mapa con una caja por control y el perfil), **Tiempo previsto** (ver más abajo) y el botón **Analizar puertos de la ruta**, que abre su propio análisis (ver **Perfiles de puertos**). **Mapas ilustrados:** **Ficha «versión club»** (un cartel de la ruta con los colores de un club; ver más abajo), Al-Ballut, personal, «Juego de Tronos». **Web y móvil:** página interactiva (abre el mapa, el perfil y la tabla en el navegador, permite cambiar salida y paradas y, con **Descargar GPX con waypoints**, guardar la misma ruta con waypoints que se describe abajo), **Ruta para una web** y **Llevar en el móvil**, que salen de la página interactiva (al marcarlas, se marca también ella). Debajo, en **Opciones de los mapas**, están juntas todas las opciones de representación: tipo de mapa de la infografía, orientación de la hoja, colores del mapa personal, marca de los documentos (club u organizador), rótulos de localidades, track por pendiente y servicios. Debajo va **Track y perfil animado**, el vídeo de la ruta (ver más abajo): al marcarlo aparecen sus opciones. Al marcar la ficha aparece el bloque **Ficha de club**, con sus campos y el enlace a los perfiles de club. Por defecto van marcadas la tabla de tiempos, la infografía, la página interactiva y Llevar en el móvil; los **mapas ilustrados** van desmarcados porque descargan muchos más datos de OpenStreetMap y, con una conexión lenta o el servidor saturado, tardan mucho o salen incompletos: márcalos solo si los vas a usar (sin ellos, VenB pide a OpenStreetMap solo lo que usa la infografía). Los documentos que se marcan al empezar cada ruta se eligen en **Ajustes > Planificador**. La infografía y los mapas salen siempre en A4, listos para imprimir. Con **Orientación de la hoja** en «Automática», van en vertical o, si la ruta es más ancha que alta, en horizontal; también puedes elegir siempre **Vertical** o **Apaisada**. En el mapa personal y en el «Juego de Tronos», el perfil va dentro de la hoja, y el mapa deja sitio al título y al cuadro de datos sin tapar el track. El mapa **«Juego de Tronos»** imita los mapas antiguos de fantasía: relieve sombreado a partir del modelo del terreno, iluminado desde el noroeste para que las sierras se vean en relieve, con colores por altitud (llanura verde, colinas ocres, sierras pardas y roca clara en las cumbres de más de 1.200 m), bosques con textura de copas, agua color petróleo, tipografía antigua y la salida con un sol rojo; conserva el cuadro de datos, el perfil y los controles numerados del mapa personal. Los tres mapas llevan, además de sierras, ríos y embalses, un pueblo en miniatura sobre el casco urbano de cada localidad de la ruta y de los pueblos cercanos (las zonas residenciales de OpenStreetMap; con castillo si tiene uno, o con torre de iglesia), unas casitas en las aldeas y cortijadas junto a la ruta y árboles en las riberas y en los bosques (solo donde OpenStreetMap tiene bosque); el personal y el «Juego de Tronos», además, un puentecillo donde la ruta cruza un río dibujado (salvo si cruza en plena curva). La infografía lleva de fondo, por defecto, el mapa topográfico del Instituto Geográfico Nacional (MTN); en **Mapa de la infografía** puedes elegir también IGN Base, la ortofoto del IGN con rótulos o los mapas de OpenStreetMap (topográfico, normal o humanitario). Los del IGN son más precisos, pero solo cubren España: si la ruta sale de España, la infografía usa el topográfico de OpenStreetMap. Con **Colorear el track de la infografía según la pendiente**, el track de la infografía toma los colores del perfil (de amarillo claro, de 0 a 2 %, a granate, por encima del 8 %), según la pendiente en el sentido de la ruta en tramos de unos 200 m; las bajadas van en verde, como en el perfil, y en una ruta de varios días el borde del track conserva el color de cada día. La leyenda de pendientes va al pie. Cuando la infografía ocupa dos hojas (ida y vuelta), cada una indica «Hoja 1 de 2», etc., en la fila de la fecha. La página interactiva abre también con el topográfico del IGN (en España) y permite cambiarlo. En España, la posición y el nombre de las sierras y los puertos se contrastan con el Nomenclátor Geográfico del IGN: si una sierra está en los dos, manda la posición oficial; si solo está en uno, se conserva. Los pueblos, ríos, embalses y cumbres salen de OpenStreetMap. Con **Marcar servicios junto al track**, los mapas Al-Ballut y personal y la infografía con mapa del IGN señalan las fuentes 🚰, bares y restaurantes ☕, tiendas 🛒 y gasolineras ⛽ de OpenStreetMap a menos de 400 m del track, como mucho uno de cada tipo cada pocos km. Cada uno va en un círculo de su color (fuentes en azul, bares en marrón, tiendas en verde y gasolineras en morado) y, si el icono ha tenido que apartarse para no tapar el track, una línea fina lo une a su sitio. La leyenda «Junto al track» va al pie del mapa. Dentro de los pueblos solo se marcan los supermercados de cadena: en un pueblo, bares y fuentes siempre hay. OpenStreetMap no está completo: falta alguna fuente o algún bar, y alguno puede haber cerrado. La primera vez en una zona nueva puede tardar de 10 a 15 minutos; después, segundos. En una ruta extensa (de más de 200 km de lado, como un BRM 1000), VenB no descarga aldeas, cascos urbanos ni servicios, que no se distinguirían a esa escala, y pide ríos, cumbres y embalses solo junto al track: la descarga es mucho más rápida. A veces el servidor de OpenStreetMap está saturado y la descarga puede pasar de una hora: antes de generar en una zona nueva, **Comprobar el servidor de mapas** (junto a **Generar**) hace una consulta mínima y dice si responde bien, va lento o está saturado. Mientras se genera, una barra muestra el avance y el tiempo que queda, y **Detener proceso** (pulsándolo dos veces) lo para: lo descargado queda guardado y, al volver a generar, VenB sigue desde ahí. Si falta algún dato porque el servidor no respondió, el plan avisa de **Mapas incompletos**: los documentos sirven, y al generar más tarde VenB pide solo lo que falta. Mientras tanto, un reloj muestra el tiempo transcurrido y el paso en curso; **Ver el detalle del proceso** despliega el registro completo. Al terminar, aparecen en **Ficheros generados**: arriba, la infografía, los mapas y el vídeo en una fila que se desliza (con el dedo, la rueda o las flechas ‹ ›), cada uno con su miniatura, que se abre a tamaño completo al pulsarla, y debajo un botón por formato para descargarlo (PNG, PDF, MP4…); debajo, la ruta con waypoints, la tabla de tiempos, la página interactiva, la ruta para una web y llevar al móvil. También se pueden descargar todos juntos en un ZIP. La **ruta con waypoints** (botón **Descargar el GPX con waypoints**) está siempre, incluso antes de generar, y se rehace cada vez que cambias los puntos y pulsas **Actualizar los puntos**: un GPX con el track y todos los puntos, también los añadidos a mano, con los tipos del creador de rutas de Garmin Connect (control en los controles, inicio y fin en la salida y la llegada, genérico en el resto) y nombres en mayúsculas como «C1_CASTILLO DE LOCUBIN». El fichero se llama BRM, la distancia y la salida, con «_WP» al final (por ejemplo, BRM200_CASTILLO_DE_LOCUBIN_WP.gpx); fuera de los brevets, RUTA y los km.

![Página de un plan: avisos y datos de la ruta](img/plan_datos.jpg)

![Ficheros generados: infografía y mapa ilustrado, que se abren al pulsarlos](img/plan_ficheros.jpg)

![Tabla de Previsión, con las paradas, sus tipos y los cierres de cada control](img/plan_prevision.jpg)

![Infografía generada para un BRM 200](img/infografia.jpg)

<span class="solo-venb">**Enviar la ruta a Garmin (experimental).** En **Ruta con waypoints (GPX)**, **⌚ Enviar a Garmin Connect** guarda la ruta como recorrido privado en tu cuenta de Garmin Connect, con sus waypoints, y la manda a tus dispositivos. Necesita la cuenta de Garmin conectada en [Ajustes](#ajustes). Al pulsarlo, VenB consulta en Garmin Connect los dispositivos de tu cuenta que admiten recorridos: marca los que quieras y pulsa **Enviar ahora** (sin marcar ninguno, la ruta solo se guarda en Garmin Connect). Garmin solo admite nombres de punto de 15 letras: VenB propone uno más corto para los que se pasan, y puedes cambiarlo. El dispositivo recibe la ruta al sincronizarse con el móvil; para no esperar, abre Garmin Connect en el móvil y pulsa «Sincronizar». Es una vía no oficial: si Garmin la cambia puede dejar de funcionar, y siempre queda descargar el GPX e importarlo a mano.</span>

**Ruta para una web.** Con la página interactiva generada, **Ruta para una web** prepara un ZIP para publicarla en tu web, la de tu club o un blog: una carpeta con un nombre limpio (por ejemplo, «castillo-collados-de-frailes»; puedes cambiarlo en **Nombre de la carpeta**, pero solo con letras sin tilde ni «ñ», números, guiones, guiones bajos y puntos, sin espacios: si no, VenB avisa y no la descarga, porque la página de eventos y VenB móvil no la encontrarían; súbela sin cambiarle el nombre), con `index.html`, que lo lleva todo dentro (track, puntos y logo), y un LEEME con los pasos. **Como ficha de ruta**, los tiempos se cuentan desde la salida («+2:15») y no hay fecha, cierres ni márgenes: sirve para una ruta sugerida que cada uno hace cuando quiere. **Con horario**, es la misma página interactiva. Para publicarla:

- Sube la carpeta completa a tu alojamiento web (por FTP o con el administrador de archivos), por ejemplo dentro de una carpeta `rutas`, y comprueba que se abre en el navegador (`https://tu-web/rutas/castillo-collados-de-frailes/`).
- Para mostrarla dentro de una página o entrada, pega el **código para insertarla** que muestra VenB (un `iframe`) en un bloque HTML; en WordPress, el bloque «HTML personalizado».
- El ZIP trae también `venb-insertar.js`, fuera de la carpeta de la ruta. Súbelo una vez a la misma carpeta `rutas` (con cada versión nueva de VenB, sustitúyelo): el código para insertar lo carga y hace que cada ruta ocupe en la página justo el alto que necesita, sin barra de desplazamiento dentro. Sin él, la ruta se ve igual, con un alto fijo.
- Si escribes en **Ajustes > Planificador** la dirección de la carpeta donde subes las rutas, el código sale ya con la dirección final.
- Si generaste la infografía, su PDF va en la carpeta de la ruta, junto a `index.html`: súbelo con ella. La página no lo lleva dentro porque pesa.
- Si generaste el vídeo (**Track y perfil animado**) en MP4, va también en la carpeta (`video_ruta.mp4`). En vivirenbici.es, las rutas de la carpeta de propuestas lo enseñan en su lista (en VenB móvil y en la página de propuestas del blog).
- La carpeta de la ruta lleva también el track (`nombre-de-la-carpeta.gpx`), los mapas en PDF que generaste y `cabecera.html`: un bloque para poner encima de la ruta en tu página, con sus datos (distancia, desnivel, altitud máxima, pendiente máxima en 1 km y subidas puntuables) y tres botones: **Mapa interactivo**, **Descargar** (track y PDF) y **Subidas de la ruta** (con su km y categoría). Ábrelo con un editor de texto, copia todo y pégalo en un bloque «HTML personalizado» (en Divi, un módulo «Código»).
- El botón **Llevar en el móvil** de la página pasa la ruta directamente a la aplicación **VenB móvil** (ver más abajo): no hace falta configurar nada en tu servidor. La aplicación no va en el ZIP: es una sola, publicada en vivirenbici.es. La carpeta lleva además `ruta.json` y `.htaccess`, que solo usan las versiones de la aplicación anteriores a la 4.02: súbelos si puedes (muchos programas de FTP no muestran los ficheros que empiezan por punto: en FileZilla, **Servidor > Forzar mostrar archivos ocultos**), pero si tu administrador de archivos no te deja subir el `.htaccess`, no pasa nada.
- Si aun así la ruta no llega a la aplicación, el mismo botón ofrece **Descargar el archivo de la ruta**, que se abre luego con la aplicación (ver más abajo).

La cabecera de la página interactiva es un panel: arriba, destacados, los logotipos y el nombre del club u organizador, con un botón a su web que se abre en otra pestaña (los del perfil de club elegido al generar); debajo, el nombre de la ruta, el subtítulo y las cifras principales en tarjetas, y los botones:

- **Descargar GPX con waypoints.**
- **Ver mapa en grande:** solo el mapa a toda la pantalla, cómodo en el móvil, con botones grandes abajo: **✕ Volver**, **Perfil** (el perfil a toda la pantalla; desde él, **Mapa**) y **PDF**. El botón «atrás» del móvil también la cierra. Si la ruta está insertada en otra web, se abre en una pestaña nueva.
- **Infografía (PDF):** la infografía del plan, si se generó (si ocupa varias hojas, en un solo PDF). Es la del plan original: si has cambiado en la página la hora de salida o las paradas, VenB avisa antes de abrirla de que tus cambios no están en ella.
- **Ficha de club (PDF)** y **Ficha básica (PDF):** la ficha «versión club» y su versión sencilla, si se generaron.
- **Imprimir mi versión:** imprime en A4 el mapa, el perfil y la tabla con tus cambios. En el diálogo de impresión, **Guardar como PDF** la guarda en el móvil o el ordenador.
- **Llevar en el móvil:** en las rutas publicadas en una web. En el móvil, **Abrir en VenB móvil** abre la aplicación y le pasa la ruta, lista para guardarla; en el ordenador muestra un código QR que abre esta misma página en el móvil (con la dirección de tu web en Ajustes), donde se pulsa el botón. Si la ruta no llega a la aplicación, **Descargar el archivo de la ruta** la guarda para añadirla a mano.
- **Ver a pantalla completa**, si la ruta está insertada en otra web. La casilla **Ver los nombres de los puntos** los muestra junto a cada punto en el mapa y en el perfil; sin marcar, aparecen al pasar el ratón por encima. La referencia a VenB va al pie de la página.
- **Ventanas del mapa:** al pulsar un punto se abre su ventana (hora de paso y, en un brevet, cierre y margen); al pulsar cualquier sitio del track, una con el km, la altitud y la hora a la que pasarás por allí. Las dos llevan, cuando hay previsión, el **tiempo previsto a esa hora** (cielo, temperatura, viento respecto a la marcha y lluvia) y el enlace **👁 Ver en Street View**, que abre las imágenes de Google de ese sitio en otra ventana (en el móvil, en la aplicación de Google Maps), sin coste ni registro.

En el mapa de la página interactiva, unas flechas blancas sobre el track marcan el sentido de la marcha a cualquier zoom. Con hora de salida, los tramos que se recorren de noche (entre el ocaso y el orto de cada sitio) van sombreados en el perfil, con una 🌙 en la hora de llegada de la tabla y, bajo el perfil, entre qué km y a qué horas. Al generar, VenB consulta además en OpenStreetMap el **firme** de cada tramo: en el mapa, los tramos de tierra llevan dos bordes marrones a los lados del track y los de asfalto, una línea discontinua blanca, como la raya de una carretera; además, bajo el perfil, una franja gris oscura (asfalto) o marrón (tierra); debajo del mapa, los km de cada tipo. La información del firme sale de OpenStreetMap y puede estar incompleta; si el servidor no responde, la página sale sin firme.

Debajo de la tabla, **🌦 Tiempo previsto a tu paso**: con **Consultar la previsión**, la temperatura (y la sensación térmica), el cielo, el viento y la lluvia en puntos repartidos por la ruta (unos 25 como mucho), a la hora a la que pasarás por cada uno con la salida, las paradas y la velocidad de la página. El viento se da respecto a la marcha: **de cara**, **de costado** o **a favor**, con una flecha que indica hacia dónde sopla, con el norte arriba como en el mapa; arriba, un resumen (temperaturas, lluvia, qué parte del recorrido llevarás el viento de cara y rachas). Si la ruta tiene hora de salida y faltan menos de 16 días, la previsión se consulta sola al abrir la página, y aparece también en las ventanas del mapa. Si cambias la salida o las paradas, la previsión se vuelve a consultar. En una ficha de ruta (sin fecha), eliges ahí la salida para la previsión. El resumen empieza con el cielo a lo largo de la ruta (☀️ 🌤️ ☁️ 🌫️ 🌧️ ⛈️ 🌨️, de la salida al final), y la tabla punto a punto va plegada: se abre con **Ver la previsión punto a punto**. Tras consultarla, el mapa muestra el viento a tu paso: flechas en un círculo junto al track, hacia donde sopla el aire, más grandes cuanto más fuerte y de color según la marcha (rojo de cara, gris de costado, verde a favor); **Ver el viento en el mapa** las oculta. La previsión es de Open-Meteo (gratuita, sin registro) y se consulta desde el navegador de quien mira la página. Hay previsión hasta unos 16 días antes de la salida; más allá de 3 días es poco fiable, y en rutas de varios días la parte final puede quedar sin previsión.

El mapa base se carga de los servidores del IGN (en España) o de OpenStreetMap, que piden no abusar: para una página con muchas visitas, mejor el mapa del IGN, con el que abre por defecto.

Las rutas se guardan en `VenB-datos/planificador/` (una carpeta por ruta, con lo subido y lo generado) y aparecen en **Tus rutas**; desde ahí se abren de nuevo o se borran. Las copias de seguridad las incluyen. La caché de mapas y altitudes está en `.venb/mapas` y puede borrarse sin problema.

Los créditos de los documentos en PDF, de las páginas web y de los perfiles en SVG se pueden pulsar: el nombre y el logotipo del club abren su **Página web** (si la has puesto en su perfil), y los de VenB y los de las fuentes de los datos, la suya.

La marca de los documentos (texto y logotipo) es la de `planificador_marca` en `VenB-datos/config/ajustes.json`: `{"texto": "...", "logo": "/ruta/completa/al/logo.png"}` (un PNG; si tiene fondo blanco, se quita solo). Si no la cambias, es la del autor de VenB.

En VenB y en VenB Rutas, la marca se puede elegir al generar, en **Marca de los documentos** (el primer desplegable de Opciones de los mapas; está también en el bloque **Ficha de club**, y los dos cambian a la vez), entre los perfiles de **Ajustes > Perfiles de club u organizador** (en VenB, sin elegir ninguno, es la de `ajustes.json`). Puedes tener todos los que quieras: **Añadir un club u organizador** abre el formulario de alta: nombre, web, texto de la marca, hasta 4 logotipos y, para la ficha «versión club», los **colores** (fondo y acento) y, si el club puntúa los puertos, los **puntos** de cada categoría. Los logotipos se guardan sin márgenes y, si son muy grandes, reducidos a 1.024 píxeles de lado. Si un logotipo tiene un fondo de un solo color, la casilla **Quitar el fondo de color liso** (al subirlo) o el botón **Quitar el fondo** (en un logotipo ya guardado) lo vuelve transparente sin tocar el interior del dibujo; la vista previa, sobre fondo a cuadros, muestra cómo queda, y **Recuperar el original** lo deshace. Debajo de cada logotipo está su **versión blanca** sobre el color del club, la que lleva la ficha: lo blanco del dibujo (el interior de unas ruedas, unas letras blancas) queda transparente y todo lo demás, colores y negro, pasa a blanco. Un logotipo de color sin blanco dentro, como un escudo morado y amarillo, se separa por tonos: lo oscuro a blanco y lo claro transparente. Si algo no se lee (por ejemplo, un logotipo blanco sobre un fondo de color que no se ha podido quitar del todo), **Invertir la versión blanca** lo cambia. El Planificador propone en cada ruta nueva el último club usado.

### Ficha «versión club»

Un cartel A4 de la ruta para anunciarla en las redes o en la web de un club, con su logotipo en blanco y sus colores. Marca **Ficha «versión club»** en Generar, elige el **Club u organizador** (será la marca de todos los documentos que generes; un aviso lo recuerda; si no está en la lista, **Dar de alta un club nuevo** abre el formulario de Ajustes en otra pestaña) y rellena lo que quieras en el bloque **Ficha de club**, que aparece al marcarla (todo es opcional):

- **Número de etapa:** con él, la cabecera dice «ETAPA 12» y el nombre de la ruta va debajo; sin él, la cabecera es el nombre de la ruta.
- **Colores:** los del perfil del club o los que elijas en **Más opciones**. Sobre un fondo oscuro, el logotipo y los textos van en blanco. Sobre un fondo claro (blanco, por ejemplo), los textos van en oscuro y el logotipo, en color; un logotipo blanco, que ahí no se vería, va en oscuro.
- **Tipo de ruta** (carretera, gravel, montaña, mixta o urbana) y **Mapa:** el personal, Al-Ballut, «Juego de Tronos» o uno de los del IGN o de OpenStreetMap.
- **IBP**, **Dificultad** y **Puntuación de la ruta:** si los dejas vacíos, los calcula VenB (ver abajo).
- **Dirección del track para el código QR:** la página de la ruta o el GPX publicado. Sin ella, la ficha no lleva QR.
- **Texto de la ruta** (hasta 900 caracteres; la primera frase va en negrita): sin texto, el mapa ocupa todo el ancho.
- **Bandera**, abajo a la izquierda: la de España, la de cada comunidad o ciudad autónoma y las de varios países. Si no está, **¿No está? Sube la tuya** la guarda para todas tus rutas. Las de franjas sencillas, como la de España, se dibujan como barras en perspectiva; las demás, como la bandera, algo inclinada.
- **Texto grande del pie**, con contorno («Calendario 2027»).

La hora y la fecha salen de la salida del plan (sin hora de salida, no aparecen); los km, el desnivel, el tiempo estimado y la velocidad media, del plan. Los **puertos puntuables** son los de categoría Especial y de 1.ª a 3.ª de la ruta. Si la has analizado en **Perfiles de puertos** (botón **Analizar puertos de la ruta**), son los marcados allí, con tus cambios de pie y cima; si no, los que encuentra VenB en el track con el mismo método. Son los mismos en la ficha, en su texto y en la cabecera para la web. Si cambias los puertos, vuelve a generar la ficha. En la ficha se cuentan por categoría y, en el perfil, se resaltan y llevan su categoría, longitud y pendiente. Si el club tiene puntos por categoría, la ficha los muestra y suma la **puntuación de la ruta**. La **dificultad** sale del coeficiente de toda la ruta (CD, el mismo método que el de los puertos, con el llano contando 1 por km): menos de 100, fácil; hasta 200, media; hasta 350, difícil; más, muy difícil. Si escribes el IBP, sustituye al coeficiente. Sin club, la ficha lleva tu marca de Ajustes en blanco y los colores por defecto.

**Ficha básica.** Con la ficha «versión club» se genera también una versión sencilla, en otra hoja A4 (PDF y PNG): arriba, el logotipo del club en color, el nombre de la ruta y la fecha, la hora y el lugar de salida; debajo, el mapa con el track en un trazo rojo, la distancia, el desnivel, la pendiente máxima (la del peor tramo de 100 m) y el perfil, en otro trazo rojo. La salida, los controles y el final llevan su nombre en negrita en el mapa y en el perfil (en el perfil, también el km); los puntos de paso con la casilla **Mapa** marcada, en letra normal. Unas flechas blancas marcan en el mapa el sentido de la marcha. Para que no se amontonen, solo salen los puntos de paso que están a 5 km o más de los demás (en rutas de más de 125 km, a 1/25 de la distancia total). El perfil indica la altitud de la salida, del final y de los puntos más alto y más bajo de la ruta, y la de los demás puntos donde cabe. Con la casilla **Ficha básica sin rótulos**, en el bloque **Ficha de club**, sale desnuda: solo el track y el perfil en trazos rojos, con la marca de salida (y la del final, si es otro sitio), sin nombres, controles, altitudes ni flechas. El mapa es el elegido en **Mapa**; si es uno de los ilustrados, IGN Base (fuera de España, OpenStreetMap).

### Tiempo previsto (documento)

Con **Tiempo previsto** marcado en Generar, VenB hace un documento A4 vertical con la previsión a tu paso: arriba, el mapa de la ruta con el viento dibujado con flechas en una rejilla (hacia donde sopla; más largas y oscuras donde sopla más, con una flecha de referencia de 10 km/h), la marca de dónde anochece y amanece, y el track coloreado según el viento respecto a la marcha (rojo de cara, gris de costado, verde a favor), con las horas de paso, cada una con la temperatura y el icono del cielo previstos; debajo, sobre los km de la ruta y con las horas de paso arriba, la temperatura y la sensación térmica, con iconos del cielo (sol, nubes, niebla, lluvia, tormenta o nieve) de la salida al final, la dirección del viento (hacia dónde sopla, con el norte arriba), la componente de cara o a favor en km/h, la probabilidad de lluvia y el perfil. Arriba, un resumen con las temperaturas, la lluvia, qué parte del recorrido llevarás el viento de cara, de costado o a favor, y las rachas. Se consulta un punto cada 2 km (en rutas largas, más espaciados) a la hora de paso del plan. Los tramos que se recorren de noche (entre el ocaso y el orto) van sombreados en todas las gráficas. Si no se prevé lluvia, un recuadro lo dice con el cielo más frecuente.

Necesita la hora de salida y conexión, y solo hay previsión hasta unos 16 días antes; más allá de 3 días el documento avisa de que es poco fiable. Si no se puede hacer, el plan lo explica al terminar de generar y el resto de documentos sale igual. Es una foto del momento en que se genera: para la previsión al día, vuelve a generarlo en los días previos o usa la de la página interactiva o la de VenB móvil.

### Vídeo de la ruta

Con **Track y perfil animado** marcado (debajo de Opciones de los mapas), VenB hace un vídeo en el que el track se dibuja solo, con un punto rosa que avanza, el perfil creciendo, los km y el desnivel acumulado, y los controles con su nombre en vertical, tenues hasta que el punto llega a ellos. Es el mismo dibujo que el **Recorrido animado** de VenB móvil. Los nombres largos se recortan; si hay más controles de los que caben, los demás quedan marcados solo con su punto. En cuadrado y con fondo transparente, sirve para ponerlo en una esquina de tus vídeos. En su bloque de opciones eliges:

- **Fondo:** **transparente**, que da un WebM (VP9) y un MOV (ProRes 4444) para editores de escritorio como Kdenlive; o MP4 sobre **verde croma** (en el editor, quita el verde) o sobre **negro** (en el editor, fusión «Pantalla»), para editores del móvil que no leen vídeo con transparencia, como InShot; o sobre **otro color**; o MP4 sobre el **mapa de la zona** (IGN Base) o la **ortofoto de la zona** (PNOA del IGN, con rótulos), oscurecidos para que el track y los textos se lean bien, con la atribución del mapa al pie: es un vídeo completo, para ponerlo entero y no en una esquina. Fuera de España, los dos usan el topográfico de OpenStreetMap (OpenTopoMap). Las teselas se descargan la primera vez y quedan guardadas.
- **Duración del recorrido:** 6, 10 (por defecto) o 15 segundos, más 3 de pausa al final con la ruta completa.
- **Formato:** **cuadrado** (por defecto), **horizontal** (16:9, con el mapa a la izquierda y los nombres, el perfil y las cifras a la derecha) o **vertical** (9:16, para el móvil).
- **Tamaño:** 720 px (por defecto) o 1080 px en el lado corto. En horizontal son 1280 × 720 o 1920 × 1080.
- **Fluidez:** 30 (por defecto) o 60 imágenes por segundo. Con 1080 px y 60 imágenes/s, el vídeo tarda más en hacerse y pesa más. Para la lista de rutas propuestas de una web, elige cuadrado y 720 px.

En Ficheros generados sale con su miniatura y los botones de descarga. Hace falta **ffmpeg**: en Linux, instálalo con `sudo apt install ffmpeg`; en Windows lo instala VenB. Si falta, o si no se puede descargar el mapa de fondo, el plan lo avisa y el resto de documentos se genera igual.

### VenB móvil

**VenB móvil** es una aplicación web para el móvil: lleva tus rutas con su mapa y su perfil, te dice dónde estás, cuánto has hecho y cuánto falta y si vas en plan, y **funciona sin cobertura**. Se instala desde el navegador, sin tienda de aplicaciones, y se actualiza sola cuando hay conexión: cuando ha descargado una versión nueva, un aviso arriba (**Hay una versión nueva: toca para usarla**) la pone en marcha sin cerrar la aplicación. Antes se llamaba «VenB en ruta»: es la misma, en la misma dirección. Es la misma para todos: está en `https://www.vivirenbici.es/uploads/rutas/app/` y lee las rutas de cualquier web.

**Llevar una ruta al móvil.** En la página del plan, **📱 Llevar al móvil** tiene dos pasos:

1. **Instala la aplicación** (una sola vez): escanea el código QR con la cámara del móvil y ábrela. En **Android** (Chrome), menú **⋮ > Instalar aplicación** o **Añadir a pantalla de inicio**; en el **iPhone** o el **iPad**, en Safari, **··· > Compartir > Añadir a pantalla de inicio** (en versiones anteriores a iOS 26, el botón **Compartir** de la barra de abajo), con **Abrir como app web** activado; el botón **Instalar** de la aplicación explica los pasos según el navegador. Hazlo desde la página de VenB móvil, no desde la de una ruta. En el iPhone, la aplicación instalada guarda sus rutas aparte de Safari: instálala antes de guardar rutas y añade las de una web con su archivo (**＋ Añadir una ruta**).
2. **Pasa la ruta**: **Descargar el archivo de la ruta** guarda un fichero `.venb.json`. Envíatelo al móvil (por correo, mensajería o Drive) y, en la aplicación, **＋ Añadir una ruta** y elígelo. En Android también puedes abrirlo desde el correo o la mensajería con **Compartir > VenB móvil**.

Si mandas la ruta a otra persona, envíale también el enlace de la aplicación: sin ella instalada, su móvil no sabe abrir el archivo.

Si la ruta está publicada en una web (ver **Ruta para una web**), basta el botón **Llevar en el móvil** de su página: en el móvil, **Abrir en VenB móvil** abre la aplicación y le pasa la ruta; en el ordenador muestra un código QR que abre la página en el móvil.

**La pantalla de rutas.** Bajo el título, cuatro botones: **Mis rutas**, **Próximos eventos** y **Rutas propuestas** llevan a sus bloques, y **Cargar tu propio track** abre la carga de rutas (ver abajo). Cada bloque tiene su color y, en la cabecera, el número de rutas: **Mis rutas** (azul), las guardadas en el móvil, con la marca **✓ En el móvil**; **Próximos eventos** (rojo), con la salida por llegar o hace menos de 24 horas, el más cercano primero; **Rutas propuestas** (ocre), las genéricas, sin fecha, y las recomendadas de vivirenbici.es en el Sur de Jaén; y **Eventos pasados** (gris), el más reciente primero, plegado: toca la cabecera para abrirlo. Los eventos y las propuestas que publica vivirenbici.es llevan **Guardar** y, si los tienen, **Infografía**, **Ficha** y su vídeo; si no hay infografía ni ficha, **Ver en la web** abre su página. Al guardar una ruta, pasa a Mis rutas y deja de salir en los otros bloques.

**Crear una ruta en el móvil.** **Cargar tu propio track** crea una ruta sin ordenador:

1. **Track:** elige el GPX. Si no trae altitudes, la aplicación las consulta en Internet (Open-Meteo).
2. **Hoja de ruta** (opcional): una hoja de cálculo XLSX, ODS o CSV con las columnas **Control** («Sí», «X» o el número, como «C3»), **Ubicación** y **km**, y **Cierre** si la trae. Si los km de la hoja no coinciden con los del track, se ajustan con los waypoints de control del GPX («C1…») o, si no los hay, en proporción. Sin hoja, los puntos son los waypoints del GPX. Las hojas de organizador en PDF solo las lee VenB de escritorio.
3. **Datos de la ruta:** nombre; tipo (**Ruta libre** o **Brevet (BRM)** con su distancia: la salida y el final son controles y los cierres son los del reglamento); hora de salida (opcional); ritmo, con la **velocidad media en movimiento** o el **tiempo objetivo** (con paradas); y la parada en cada control.
4. **Puntos de la ruta:** encima, un mapa con el track y los puntos: **toca el track** donde quieras un punto (acerca el mapa para afinar) y escribe su nombre en la lista; al tocar un punto del mapa, la lista va a sus datos. En la lista, cada punto con su km, nombre, tipo, si es control y su parada (vacía: la de los controles, o ninguna). **＋ Añadir un punto** añade otro escribiendo su km; ✕ lo quita. La salida y el final se añaden solos. Los waypoints del GPX traen su tipo cuando lo tienen (agua, comida, cima, peligro, mirador…, con los tipos de Garmin Connect o los símbolos de los GPS), y los llamados «C1», «CP2»… o de tipo control son controles.

Abajo, el resumen dice la distancia, el desnivel, el tiempo previsto (en movimiento y en paradas) y la llegada. **Crear la ruta** la guarda en el móvil con su mapa, como cualquier otra. Las horas se calculan con el mismo método que el Planificador; la altitud es la del GPX, sin el modelo del terreno del IGN, así que el desnivel puede variar algo. Para cambiarla después: **⏱ Plan > ✎ Editar la ruta**.

En Android, con la aplicación instalada, también puedes abrir un GPX desde WhatsApp, el correo o Descargas con **Compartir > VenB móvil**: se abre la carga de rutas con ese track. En el iPhone no se puede; elige el GPX desde **Cargar tu propio track**.

**Sacar una ruta del móvil.** En **⏱ Plan** de cualquier ruta: **⬇ GPX con waypoints** guarda el track con todos los puntos (con los tipos de Garmin Connect, para el ciclocomputador o el creador de rutas de Garmin), **↗ Compartir la ruta** la pasa a otra persona (ver abajo) y **⌚ Enviar a Garmin Connect** comparte ese GPX para que elijas la aplicación de Garmin Connect. Garmin solo admite nombres de punto de 15 letras: si hay más largos, antes los lista con uno más corto propuesto, que puedes cambiar.

**Compartir la ruta.** En **⏱ Plan > ↗ Compartir la ruta** hay dos formas:

- **Como archivo:** **Compartir archivo** abre el menú de compartir del móvil con el archivo `.venb.json`, que lleva tu hora de salida y tu velocidad. Si el móvil no lo ofrece, el archivo queda en Descargas: envíalo desde allí o, en WhatsApp, con **📎 > Documento**. Quien lo reciba lo guarda y, en su VenB móvil, pulsa **＋ Añadir una ruta** y lo elige.
- **Por WhatsApp:** **Abrir WhatsApp** prepara un mensaje con el nombre, la distancia, el desnivel, la salida y un enlace que abre la ruta en VenB móvil; solo tienes que elegir el contacto o el grupo. El enlace lleva tu hora de salida y tu velocidad; si quien lo abre ya tiene la ruta, la aplicación le pregunta antes de cambiar las suyas. Vale para las rutas publicadas en una web que VenB móvil abre con enlace directo, como las de vivirenbici.es. Las creadas en el móvil y las recibidas como archivo no tienen enlace: compártelas como archivo.

Al guardar una ruta, la aplicación descarga sus datos y el mapa a lo largo del track, con detalle hasta el nivel de calles (unos 15–40 MB; mejor con wifi), y pide permiso para usar tu ubicación. Cuando dice **«✓ Lista para usarse sin cobertura»**, prueba en modo avión que se abre y que **📍 Dónde estoy** funciona: así sabes que en ruta no te fallará.

En ruta:

- **📍 Dónde estoy** sitúa tu posición en el mapa y en el perfil: km hechos y que faltan, altitud, metros subidos y por subir. Si la ruta pasa varias veces por el mismo sitio (un tramo de ida y vuelta), decide cuál es: por tu posición anterior solo si es evidente (ya pasaste por una de ellas), si no por la hora del plan y, si tampoco está claro, te pregunta **¿Por dónde vas?** y recuerda la respuesta. En la hoja de **⏱ Plan** puedes cambiar de pasada con un toque. La posición se calcula en el móvil y no se envía a ningún sitio.
- **⏱ Plan** (el botón cambia de color: verde si vas en plan o adelantado, rojo con más de 5 min de retraso o sin margen en el próximo control) abre una hoja con tu adelanto o retraso y la tarjeta **Próximos puntos en la ruta**: los tres siguientes, el próximo control si no está entre ellos y, siempre, el final; una línea dice cuántos puntos se omiten. De cada uno, su nombre, la hora a la que llegarás a tu ritmo, la distancia que falta, el km y el tiempo previsto allí (si has consultado la previsión); en un brevet, si el margen sobre el cierre baja de una hora, también el cierre.
- **Antes de la hora de salida**, el plan no cuenta adelantos ni retrasos: el botón muestra la hora («Sale 08:30») y la hoja dice cuánto falta y pregunta si quieres empezar ya. **Empezar ahora** cuenta el plan desde ese momento y desde donde estés, al principio o a mitad de la ruta; en un brevet, los cierres siguen contando desde la hora oficial. **Volver a esa hora** lo deshace. Con **Esperar a la hora**, el plan empieza solo cuando llega.
- **Velocidad media** (en la hoja de **⏱ Plan**, bajo la hora de salida): la velocidad en movimiento con la que se calculan las horas de paso. Al cambiarla se recalcula todo el plan, con el mismo efecto de las cuestas y la fatiga; las paradas y los cierres no cambian. **Volver a …** borra tu cambio y recupera la velocidad con la que se guardó la ruta. La infografía y la ficha de club que trae la ruta son documentos ya hechos y conservan sus horas.
- **Al llegar al final**, la ruta queda terminada: la hoja ya no da estimaciones, sino la hora de llegada, el **tiempo total** real desde la salida y la diferencia con el plan, y el botón muestra 🏁 y ese tiempo. Se mantiene hasta que pones una hora de salida posterior; si se ha dado por terminada sin estarlo, pulsa **No he terminado**. Sin hora de salida (una ficha de ruta), escribe la tuya. **Seguirme** actualiza la posición cada 10 segundos mientras la pantalla esté encendida; si mueves el mapa con el dedo, deja de centrarlo.
- **🌦 Tiempo previsto a tu paso** (en la hoja de **⏱ Plan**): la misma previsión que la página interactiva. Si has pulsado **📍 Dónde estoy** hace poco y estás en la ruta, empieza donde estás y cuenta tu adelanto o retraso; si no, toda la ruta desde la salida. Con cobertura consulta la previsión y la guarda; sin cobertura muestra la última consultada, diciendo cuánto hace. Con hora de salida y cobertura, la aplicación la consulta sola al abrir la ruta (si la guardada tiene más de una hora). Arriba, un mapa sencillo del recorrido enseña en cada sitio el cielo, la hora de paso y la temperatura. Con hora de salida y dentro del alcance de la previsión (unos 16 días), **📄 PDF del tiempo** hace el mismo documento del tiempo que VenB de escritorio y lo abre en el lector de PDF; si el móvil no lo abre solo, pulsa **Abrir el PDF**.
- **🎬 Recorrido animado** (en la hoja de **⏱ Plan**): el track se dibuja solo sobre el mapa de la zona, con el perfil, los km, el desnivel y los puntos con su nombre, como el vídeo de VenB de escritorio. Funciona con cualquier ruta guardada y sin cobertura (entonces, solo con el mapa guardado junto al track). Si hay muchos puntos, salen los que caben, primero los controles. No crea un fichero de vídeo.
- **📄 Infografía (PDF)** (en la hoja de **⏱ Plan**): la que trae la ruta de VenB de escritorio o, si no la lleva, una sencilla, sin mapa: distancia, desnivel, tiempos, el perfil con los puntos, los tramos de noche y el firme, y la tabla con la hora de paso por cada punto. Se abre en el lector de PDF.
- **📄 Ficha de club (PDF)** (en la hoja de **⏱ Plan**): en las rutas de VenB que la llevan, la ficha «versión club». Se guarda en el móvil con la ruta, como su infografía, y se abre también sin cobertura.
- **De noche y firme:** con hora de salida, los tramos de noche van sombreados en el perfil, y la hoja de **⏱ Plan** dice entre qué km y a qué horas. Si la ruta trae el firme, la hoja dice también cuántos km son de asfalto y cuántos de pistas o senderos (los datos son de OpenStreetMap y pueden ser incompletos) y, en el mapa, la tierra va con bordes marrones a los lados del track y el asfalto con una discontinua blanca, y los dos, en una franja bajo el perfil (gris oscuro asfalto, marrón tierra). Las flechas blancas del track marcan el sentido de la marcha.
- **Ventanas del mapa:** al tocar un punto o el track se abre una ventana con el km, la altitud, la hora a la que pasarás (con hora de salida, contando tu adelanto o retraso si has pulsado hace poco **📍 Dónde estoy**), el tiempo previsto a esa hora (el último consultado, también sin cobertura) y **👁 Ver en Street View** (necesita cobertura; abre Google Maps).
- **Tiempo en el mapa:** con previsión consultada, el mapa enseña sin tocar nada un rótulo junto a cada punto y, entre dos puntos separados más de 25 km, otros entre medias: cielo, temperatura a la hora de paso, flecha del viento (hacia dónde sopla, con el norte arriba; roja si te da de cara, verde a favor, gris de costado) y 💧 con la probabilidad de lluvia si pasa del 30 %. Cada rótulo se pone junto a su sitio sin tapar los iconos; al alejar el mapa se quitan los que no caben y al tocar uno se abre su ventana.
- **Perfil:** con dos dedos se amplía y arrastrando se desplaza; **⟲** vuelve a la escala normal. Al tocar un punto del perfil, el mapa va a ese sitio con algo más de zoom y lo marca con un punto amarillo (en el perfil, con su km y su altitud); tu posición, el punto azul, parpadea para distinguirla. **📍 Dónde estoy** quita la marca.
- **🛰 Ortofoto** (botón arriba a la derecha del mapa): cambia el fondo a la ortofoto del IGN (solo España) y **🗺 Mapa** lo devuelve. La ortofoto se descarga en directo, solo de la zona que ves, así que necesita cobertura y gasta datos (más o menos 1 MB cada vez que mueves o amplías el mapa); se guardan solo las últimas imágenes vistas, para cortes breves. Sin cobertura vuelve sola al mapa guardado con la ruta. La aplicación recuerda el fondo elegido.
- **Las demás rutas en el mapa:** con una ruta abierta, las otras de **Mis rutas** salen también en el mapa, en morado y más finas. Al tocar una, una ventana da su nombre, distancia, desnivel y salida, y **Abrir** cambia a ella. Si tiene hora de salida y la previsión consultada, lleva sus propios rótulos con la hora de paso y el tiempo, que solo salen con el mapa algo acercado y donde no tapan los de la ruta abierta. **🗺 Ver todas en el mapa** (debajo de Mis rutas) las enseña todas juntas, cada una de un color, sin abrir ninguna. Al borrar una ruta deja de dibujarse. Sin cobertura solo hay mapa alrededor de cada track: lo demás se ve en gris.
- **Mis rutas**: cada ruta con lo que ocupa y de dónde viene (una web, un archivo o «creada en el móvil»), **Abrir** y **Borrar**, el espacio total y **Borrar todas las rutas**. Si la salida de una ruta fue hace más de 30 días, la aplicación propone borrarla.

**Si no te sitúa.** Comprueba que el móvil tiene la ubicación activada y que el navegador tiene permiso: en Android, **Ajustes > Aplicaciones > Chrome > Permisos > Ubicación > Permitir solo mientras se usa**; en el iPhone, **Ajustes > Privacidad > Localización > Safari > Mientras se usa**. Quita el ahorro de batería para el navegador: con él, el móvil puede tardar en dar la posición.

**Para los participantes de una prueba**, la página de descargas de VenB tiene una hoja de una página para imprimir o repartir, «Llevar una ruta al móvil» (`Llevar_al_movil_VenB.pdf`), con estos pasos y el código QR de la aplicación.

**Cerrar la aplicación.** Pulsa «atrás» desde Mis rutas o ciérrala como cualquier otra aplicación. Abierta no gasta batería: el GPS solo se usa cuando pulsas **📍 Dónde estoy** o con **Seguirme**.

**Grabar el recorrido.** VenB móvil no graba el track: una página web no puede seguir el GPS con la pantalla apagada. Para grabar, usa tu ciclocomputador o una aplicación libre como **OpenTracks** (Android, solo graba) u **OsmAnd** (Android e iPhone, también navega con el GPX con waypoints). En las dos, da permiso de ubicación **«Permitir siempre»** y quita el ahorro de batería para la aplicación, o el sistema la cerrará con la pantalla apagada.<span class="solo-venb"> El track grabado se pasa luego a VenB con **Análisis > Importar**.</span>

### Perfiles de puertos

En **Planificador > Perfiles de puertos**, VenB busca en un track las subidas que pueden considerarse puertos de montaña y prepara sus documentos: una ficha A4 con mapa y perfil detallado, el perfil suelto, los mapas ilustrados, el GPX del puerto y una página interactiva.

1. **Elige el track:** sube un GPX o elige una de tus rutas del Planificador. Sirve una ruta completa o el track de una sola subida. VenB consulta las altitudes del terreno (en España, las del modelo de 5 m del IGN, cada 10 m: sin las subidas y bajadas falsas que da un modelo más grueso en las carreteras de ladera; fuera de España o en rutas muy extensas, las del Planificador) y los lugares con nombre de OpenStreetMap a menos de unos cientos de metros del track: pueblos, aldeas, puertos, cimas, fuentes y miradores.
2. **Puertos encontrados.** Un perfil de toda la ruta marca cada subida con el color de su categoría; al pasar el ratón, muestra el km y la altitud. Debajo, cada puerto con su longitud, pendiente media, altitudes del pie y de la cima, desnivel (todos los metros que se suben, también los que se recuperan tras una bajada; entre paréntesis, el neto: cima menos pie), pendiente máxima (por kilómetro y en 100 m), **coeficiente de dificultad** y **categoría**. VenB le pone el nombre del puerto o la cima de OpenStreetMap que haya en lo alto y, en el subtítulo, el pueblo del pie («Desde…»).
3. **Cambiar lo que quieras:** el nombre, el subtítulo, el pie y la cima (en km del track) y los **puntos de paso**, con su tipo (los mismos que en la Previsión). **Añadir punto** añade uno. Con 📍, junto al pie, la cima o un punto, lo eliges pulsando en un mapa con el tramo del puerto resaltado, como en la Previsión del Planificador; un punto nuevo sin nombre toma el de la localidad. **Volver a proponer los puntos** sustituye los de un puerto por los que propone OpenStreetMap para el pie y la cima actuales; **Quitar este tramo** lo saca de la lista. Con **Añadir un tramo a mano** puedes estudiar una subida que no ha salido (por tener un coeficiente menor de 15) o solo una parte de un puerto. Si el tramo (o el track de una sola subida) empieza bajando, VenB pone el pie en el punto más bajo; si sigue después de la cima, la cima en el punto más alto. Pulsa **Guardar cambios y recalcular**: VenB vuelve a calcular las cifras. **Volver a detectar los puertos** empieza de cero: busca otra vez las subidas en el track y pierde tus cambios (la lista anterior queda en `puertos.anterior.json`, en la carpeta del análisis); se conservan los documentos elegidos y los ya generados.
4. **Documentos.** Marca **Generar** en los puertos que quieras, elige los documentos y pulsa **Generar**. Cada puerto tiene su carpeta en **Ficheros generados**:
    - **Ficha del puerto** (PDF y PNG, A4 vertical): título, categoría, cifras, el mapa (por defecto, el topográfico del IGN; se puede elegir otro) con el track coloreado por pendiente cada 100 m y los puntos numerados, y el perfil.
    - **Perfil** (PNG y SVG, apaisado): el perfil con sus cifras, para el blog o los vídeos. El SVG se puede editar en Inkscape.
    - **Mapas ilustrados** (Al-Ballut, personal y «Juego de Tronos»): los del Planificador, con el tramo del puerto y un perfil detallado al pie.
    - **GPX con waypoints** («PUERTO_NOMBRE_WP.gpx») y **página interactiva**, como en el Planificador.
    - **Ficha web del puerto** (`pagina_puerto.html`): una página para publicar, como las de los puertos de vivirenbici.es, con las descargas arriba (ficha y mapa topográfico, ilustración y track), los datos, el perfil con la pendiente de cada kilómetro, la ficha con el mapa del IGN y la ilustración. Lleva con ella la ficha, el perfil y el GPX; la carpeta del puerto se sube tal cual a una web.

    - **Perfil en perspectiva, estilo Tour** (PNG y PDF): como los perfiles de las etapas de las grandes vueltas, la subida vista un poco desde un lado y desde arriba: el frente amarillo con la pendiente de cada tramo, la carretera encima con su línea discontinua blanca y una base con los kilómetros, las dos del color de la pendiente de cada tramo (los mismos tramos que el perfil normal), y los puntos de paso con su nombre y altitud.
    - **Perfil 3D (experimental)** (PNG y PDF): la subida en perspectiva, como una cortina sobre el suelo, con el color de la pendiente de cada 100 m (las bajadas, en verde), los kilómetros sobre la cresta y el pie, la cima y los puntos de paso. VenB elige solo el punto de vista (de lado, girado lo justo para que las curvas no se tapen) y exagera la altura para que se aprecie; la hoja indica desde dónde se mira y cuánto se exagera. El suelo es la ortofoto del IGN en perspectiva, sin rótulos (en perspectiva se leerían mal); fuera de España, el topográfico de OpenStreetMap, aclarado, y sin conexión, una cuadrícula. También se puede hacer después, con **Ver en 3D (experimental)**, junto al perfil de cada puerto generado.

    El perfil detallado divide la subida en tramos desde el pie: cada bloque lleva el color y el porcentaje de su pendiente media (verde en las bajadas y, en las subidas, de amarillo claro, de 0 a 2 %, a casi negro, a partir del 15 %), la altitud al final de cada kilómetro y los puntos de paso numerados, con su nombre y altitud. **Tramos del perfil** elige la longitud de los bloques: **Automática** (200 m en puertos de menos de 3 km, 500 m hasta 6 km y 1 km en los demás), 1 km, 500 m o 200 m. Solo cambia el dibujo: el coeficiente y las pendientes máximas son siempre los mismos. En la página interactiva de un puerto se puede cambiar con los botones **1 km · 500 m · 200 m**, encima del mapa.

**Coeficiente y categoría.** El coeficiente de dificultad es el de [altimetrias.net](https://www.altimetrias.net) (Juanto Uribarri, «La obtención del Coeficiente de Dificultad»): a cada kilómetro se le aplica un coeficiente según su pendiente media y el del puerto es la suma (el llano y las bajadas cuentan 1; un 5 %, 7; un 8 %, 19; un 10 %, 32; un 15 %, 82; un 20 %, 157). Las pendientes con decimales se interpolan, y el último tramo, si no llega al kilómetro, cuenta en proporción. Entre paréntesis, con asterisco, va el coeficiente aplicando la tabla cada 100 m, que pesa más las rampas. Las pendientes máximas son las del peor kilómetro (y los peores 100 m) seguido en cualquier punto de la subida, no las de los kilómetros contados desde el pie: así no dependen de dónde se ponga el pie, y la máxima puede superar a la del kilómetro más duro del perfil. Categorías: **4.ª** de 15 a 29, **3.ª** de 30 a 59, **2.ª** de 60 a 119, **1.ª** de 120 a 240 y **Especial** por encima de 240; por debajo de 15 no se considera puerto. Un puerto empieza donde la pendiente pasa del 2,5 % y acaba en su punto más alto; los descansillos y las contrapendientes cortas forman parte de él, pero una bajada de más de 25 m (o de más del 12 % de lo subido) o más de 3 km sin ganar altura lo terminan.

Los análisis se guardan en `VenB-datos/puertos/` (uno por carpeta) y aparecen en **Tus análisis**, desde donde se abren o se borran.

## Ajustes

Los ajustes van en tarjetas, con cada opción a la izquierda, su valor a la derecha y una ayuda breve en gris. **Guardar ajustes** guarda los de arriba; **Valores por defecto** los devuelve a los de fábrica, salvo la temporada, la bici del rodillo, tu calendario, el origen del peso y la cuenta de Garmin.

- **Temporada y bicis:** mes de inicio de la temporada (de septiembre a abril), bici del rodillo (y si en rodillo manda sobre la bici de Garmin Connect) y días del recordatorio de cierre.
- **Avisos de Inicio:** días sin actividades, sin datos de salud o sin anotar peso, y referencia de sueño.
- **Sensores:** cuándo avisa el validador de sensores (porcentaje de tiempo sin datos y días hacia atrás) y qué sensores vigila. Consulta [Sensores sin datos](#sensores-sin-datos).
- **Brevets e Histórico:** distancia mínima de las salidas por las que se pregunta si fueron una prueba, días en que se pregunta en Inicio y distancia a partir de la cual el Histórico enlaza a Garmin Connect (0: todas).
- **Descargas de Garmin:** cada cuántas horas trae VenB lo nuevo mientras está abierta.
- **Planificador:** valores con que empieza cada ruta nueva (mapa de la infografía, parada en cada control y documentos marcados al generar), **Comprimir los PDF generados** (de unos 10 MB a 1 MB, sin diferencia visible; necesita Ghostscript, que en Linux suele venir instalado y en Windows se descarga gratis de ghostscript.com), la dirección de la carpeta de tu web donde publicas las rutas y, para usuarios avanzados, **Servidor de OpenStreetMap (Overpass)**: déjalo vacío para usar los servidores públicos; si tienes tu propio servidor de Overpass, escribe su dirección y VenB lo usará primero (más rápido y sin depender de que los públicos estén saturados o limiten tu conexión).
- **Perfiles de club u organizador:** consulta [Planificador](#planificador).
- **Peso:** elige si procede de Garmin o lo anotas a mano. Consulta [Traer el peso de Garmin](garmin.md#traer-el-peso-de-garmin).
- **Garmin Connect:** la casilla **Usar Garmin Connect**. Desmarcada, VenB funciona solo con lo que subas en [Importar](#importar-actividades-de-ficheros): no descarga nada (también detiene la descarga diaria), no envía el peso ni los nombres y no lee las bicis de Garmin; lo ya descargado se conserva y sigue contando. Marcada, debajo están el correo y la contraseña de la descarga automática, la comprobación de la conexión y la primera descarga. Consulta [Importar tus datos de Garmin](garmin.md).
- **Calendario:** pega la dirección en formato iCal de tu calendario de Google, que termina en `.ics`, para añadirlo al de Randonneurs en España. Está en la configuración de cada calendario. Es secreta, porque da acceso a tu calendario: no la compartas. Se guarda en `VenB-datos/config/calendario_url.txt`. La casilla **Mostrar las pruebas de Randonneurs en España** permite ocultarlas.
- **Copia de seguridad e importación:** descarga una copia de tus datos, restaura una copia o importa la exportación de tu cuenta de Garmin. Consulta [Copia de seguridad](#copia-de-seguridad).
- **Acceso desde el móvil o la tablet:** abre VenB a tu red local con una clave. Consulta [Usar VenB desde el móvil o la tablet](#usar-venb-desde-el-movil-o-la-tablet).

## Sensores sin datos

VenB revisa las sesiones de los últimos días (7, por defecto) en busca de sensores que dejan de enviar datos: pulsómetro, potencia, cadencia, velocidad y, en exterior, GPS. Cuenta el tiempo en que el sensor está en la sesión pero no da datos, o los da congelados (el pulso con el mismo valor durante 2 minutos o más), en cortes de 5 segundos o más. Los ceros normales no cuentan: cadencia 0 en una bajada o velocidad 0 parado. En rodillo, 0 W sí cuenta, porque allí no se rueda sin pedalear.

Inicio avisa, por sesión, cuando un sensor pasa del porcentaje elegido en Ajustes (5 %, por defecto), cuando deja de enviar a mitad de la sesión y no vuelve («el pulsómetro dejó de enviar datos a los 42 min (¿batería?)») y cuando falta en toda la sesión aunque suele estar en las del mismo tipo (¿sensor sin emparejar o apagado?). Si el afectado es el potenciómetro, la potencia y el TSS de esa sesión pueden no ser fiables. **Ver la sesión** abre su resumen en el Histórico, con los avisos, el TSS marcado como poco fiable si procede y los tramos sin datos sombreados sobre el perfil. Se revisan las actividades descargadas de Garmin y las importadas de un fichero; la primera vez, la revisión se hace en segundo plano y los avisos aparecen al volver a Inicio.

## Usar VenB desde el móvil o la tablet

Puedes abrir VenB desde otros equipos conectados a la misma red que tu ordenador, por ejemplo la wifi de casa:

1. En el ordenador, en **Ajustes → Acceso desde el móvil o la tablet**, marca **Permitir el acceso desde la red local**, escribe una clave de al menos 6 caracteres y pulsa **Guardar**.
2. Cierra VenB y vuelve a abrirla. Ajustes y la terminal muestran la dirección, del tipo `http://192.168.1.20:8877` (VenB Rutas usa el puerto 8878, para que las dos puedan estar abiertas a la vez).
3. En el móvil o la tablet, escribe esa dirección en el navegador y, la primera vez, la clave. El navegador la recuerda 90 días.

Ten en cuenta:

- Solo funciona mientras VenB está abierta en el ordenador y ambos equipos están en la misma red.
- La IP del ordenador puede cambiar si el router se reinicia: mira de nuevo la dirección en Ajustes.
- Desde otro equipo se puede consultar y anotar todo, pero no cerrar VenB, cambiar la cuenta de Garmin, hacer copias de seguridad ni cambiar este apartado.
- Tras 5 claves erróneas seguidas, la entrada se bloquea 10 minutos.
- La conexión no va cifrada: actívalo solo en redes de confianza, nunca en una wifi pública.
- **Cortafuegos.** En Windows, la primera vez que abras VenB con esta opción, el sistema pregunta si permite el acceso: elige solo **Redes privadas**. En Linux, si usas `ufw`, abre el puerto para tu red, por ejemplo `sudo ufw allow from 192.168.0.0/16 to any port 8877 proto tcp` (8878 para VenB Rutas).
- Para cerrar el acceso, desmarca la casilla y reinicia VenB. Al cambiar la clave, los equipos que ya habían entrado tendrán que escribirla de nuevo.

## Cómo se calcula la carga

- **TSS:** el de Garmin, si la actividad lo trae, porque se grabó con potencia. Si no, se estima como horas × 100 × IF². Se usa un IF de 0,72 hasta 5 horas, 0,66 de 5 a 12 horas y 0,60 por encima de 12 horas. En carrera a pie, 0,75. Caminar no suma.
- **Actividades de más de 24 horas:** el TSS se reparte a partes iguales entre sus días.
- **Forma (CTL):** media ponderada de la carga de 42 días.
- **Fatiga (ATL):** media ponderada de la carga de 7 días.
- **Frescura (TSB):** forma menos fatiga, ambas del día anterior. Por encima de cero llegas descansado; por debajo, cargado.

La frecuencia cardiaca no se usa para calcular la carga.

## Aviso semanal (solo Linux)

El instalador ofrece un aviso en el escritorio cada lunes a las 17:00, con el resumen de la semana anterior, tu forma, fatiga y frescura con un color (verde bien, amarillo atención, rojo mal), y las fechas clave próximas. Si añades `objetivo_horas_bici_semana` a `VenB-datos/config/ajustes.json`, el resumen de la semana lleva también un color: verde si lo cumples, amarillo desde el 75 % y rojo por debajo. Si el ordenador estaba apagado, llega poco después de encenderlo. En Windows no está disponible.

## Dónde están tus datos

La instalación tiene dos carpetas, una junto a la otra:

- `VenB-X.YZ`: el programa de cada versión.
- `VenB-datos`: tus datos y tu configuración. Su subcarpeta `actividades` guarda los ficheros que subes en Importar.

Lo interno de VenB está en una carpeta oculta de tu carpeta personal, `.venb`:

- `python`: los programas que usa VenB, que crea el instalador.
- `garmin`: la configuración de la descarga de Garmin, con tu contraseña.
- `HealthData`: los datos descargados de Garmin.
- `mapas`: la caché del Planificador (mapas, altitudes y datos de OpenStreetMap).
- `red_clave` y `red_sesion`: la clave de acceso desde la red local, guardada sin que se pueda leer, y la de las sesiones.

No hace falta tocarla. Las copias de seguridad guardan lo que VenB necesita de `HealthData`, pero nunca la contraseña ni la dirección del calendario.

## Copia de seguridad

En **Ajustes**, **Descargar copia de seguridad** crea un ZIP con todo `VenB-datos` y, de los datos descargados de Garmin, lo que VenB usa: los resúmenes de las actividades y los datos de salud (sueño, VFC, FC en reposo y peso). VenB comprueba cada fichero al crear la copia. Guárdala fuera de este ordenador. No incluye tu contraseña de Garmin ni la dirección de tu calendario: en un ordenador nuevo, vuelve a escribirlas en Ajustes.

Para recuperarla, en una instalación nueva o en la misma, elige el ZIP en **Importar** del mismo apartado:

- VenB comprueba la copia entera antes de tocar nada. Si está dañada, no cambia nada.
- Antes de restaurar, guarda tu estado actual en `VenB-datos/copias/` (las cinco últimas), por si quieres volver atrás.
- Los ficheros de `VenB-datos` se sustituyen por los de la copia. De los datos descargados de Garmin solo se añade lo que falta, para no pisar descargas más recientes.
- Después de restaurar en un ordenador nuevo, conecta tu cuenta de Garmin en Ajustes para que lleguen las actividades nuevas.

El mismo botón **Importar** sirve también para la exportación de tu cuenta de Garmin: VenB reconoce el tipo de ZIP.

## Actualizar

Las versiones se publican en GitHub, en la [página de descargas de VenB](https://github.com/jj99211/VenB/releases/latest), con sus novedades, el manual y una guía corta de instalación. Al abrirse (y cada pocas horas mientras está abierta), VenB lo consulta y, si hay una versión más reciente, lo avisa en **Inicio** (en VenB Rutas, en el Planificador). En **Ayuda > Acerca de** se ve cuándo se comprobó por última vez, y **Buscar ahora** lo vuelve a mirar. Para que no lo compruebe nunca, pon `"buscar_actualizaciones": false` en `VenB-datos/config/ajustes.json`.

**Actualizar ahora**, en el aviso, lo hace todo: descarga la versión nueva, comprueba que el fichero es el publicado, cierra VenB y ejecuta el instalador de la versión nueva en la terminal (en Windows, en una ventana nueva), que no pregunta nada: lo opcional que no tuvieras instalado, como la descarga de Garmin, se queda como estaba. Al terminar, VenB se abre con la versión nueva y la pestaña del navegador se recarga sola; suele tardar uno o dos minutos. Si algo falla, la versión anterior sigue instalada. Desde el móvil o la tablet no se puede actualizar.

También se puede actualizar a mano, y así hay que hacerlo una vez desde la 3.39 o anteriores, que buscaban las versiones en Google Drive y no tienen el botón: cierra VenB, descomprime el ZIP nuevo donde quieras (por ejemplo, en Descargas) y ejecuta su instalador: **INSTALAR-EN-WINDOWS** o `bash instalar-en-linux.sh`. El instalador recuerda dónde instalaste VenB la vez anterior (lo anota en la carpeta oculta `.venb` de tu usuario; si vienes de una versión anterior a la 3.34, lo deduce del icono de VenB del escritorio), comprueba que tus datos siguen allí y te dice qué contienen, copia allí la versión nueva y hace que el icono la abra; `VenB-datos` no se modifica. Al terminar, puedes borrar el ZIP y la carpeta donde lo descomprimiste. Las versiones anteriores se borran si no tienen nada añadido ni modificado; si conservan algo, el instalador te lo indica.

Si has movido la carpeta de VenB, el instalador te pregunta dónde está ahora `VenB-datos`; nunca crea una vacía sin preguntarte. Si Windows abre el ZIP como una carpeta y ejecutas el instalador desde ahí, te avisará de que primero hay que extraerlo.
