# Cambios

Novedades de cada versión de VenB y VenB Rutas (las dos ediciones comparten número de versión).

## 4.38

- **Hojas de ruta de las Super Randonnées:** el Planificador ya lee el impreso de las SR (PDF, ODS y XLSX), que no trae horas y marca los controles con una «C». Propone solo el tipo Super Randonnée, con sus 60 h. También lee otras hojas que antes fallaban, como los XLSX con los km en fórmulas.
- **Subir otra hoja de ruta:** si la hoja no se puede leer, el plan lo avisa y permite subir otra sin repetir el track, con un ejemplo de formato compatible. También se puede cambiar la hoja de un plan en «Datos de la ruta».
- **Km que retroceden:** si la hoja tiene un km menor que el anterior, VenB avisa de qué punto es y no lo incluye.
- **Fotos de los controles de una Super Randonnée (experimental):** VenB saca las fotos de muestra del organizador, con su texto, de la web de la prueba, de un PDF o de la hoja XLSX, y las empareja con los controles. También puedes añadirlas una a una, con su texto, en el ordenador o en VenB móvil. El km de cada foto sale del documento o del control y se puede cambiar; si no coincide con la hoja de ruta, VenB lo señala. Se ven en VenB móvil sin conexión y en un PDF. El sitio de cada foto depende de los datos del organizador y puede no coincidir con el punto exacto del track.
- **VenB móvil, siguiente control:** una ficha a pantalla completa con el km, lo que falta y la hora prevista; en una Super Randonnée con fotos, también la foto de muestra.
- **Velocidad en las Super Randonnées:** la de partida baja un 5 % en todos los tramos respecto a una ruta normal, con un aviso.
- **Hojas con población y vía en columnas distintas:** el nombre del punto es la población, y no se pierden los controles sin vía.
- **VenB móvil:** tipo «Super Randonnée (60 h)», lectura de la hoja de cálculo del organizador (XLSX, ODS o CSV) y ejemplo de hoja descargable.
- **Vídeo 3D, compartir:** el botón «Compartir» no hacía nada con los vídeos de más de 50 MB, el máximo que admite el navegador. Ahora solo sale si el vídeo se puede compartir; si no, queda «Descargar» y se comparte desde la galería.

## 4.37

- **Vídeo 3D, fotos seguidas:** las fotos y los vídeos hechos en menos de 1 km salen uno tras otro, sin volver al mapa entre ellos.
- **Vídeo 3D, subtítulos propuestos:** VenB propone el nombre del sitio (el punto del plan, el puerto, el mirador o el pueblo más cercano), que puedes dejar, cambiar o borrar.
- **Vídeo 3D de una ruta hecha, en el ordenador:** el Planificador ofrece tus 5 últimas salidas, ya descargadas de Garmin Connect, sin buscar el GPX. Junto al botón del GPX, un aviso explica cómo conseguirlo para las demás.

## 4.36

- **Vídeo 3D de una ruta que ya has hecho, sin crear un plan.** En VenB móvil, con el botón **🎥 Vídeo 3D de una ruta hecha** y el GPX que grabaste; en el ordenador, desde el Planificador con un GPX o desde el resumen de una actividad del Histórico, sin elegir ningún archivo. La fecha, el tiempo total y las horas de paso salen del track, y con ellas se colocan también las fotos sin ubicación.
- **VenB móvil, compartir un GPX:** si el track trae horas, pregunta si quieres crear una ruta o hacer el vídeo.

## 4.35

- **Vídeo 3D con tus fotos**, en VenB móvil (hoja **⏱ Plan**) y en el Planificador: un vuelo sobre el relieve que sigue la ruta, con sus controles y puntos, hasta 50 fotos y vídeos colocados solos por su ubicación o su hora (o a mano), subtítulos y música. Vertical, horizontal o cuadrado, para ver, descargar o compartir. Se hace en tu dispositivo: las fotos no se envían a ningún sitio.
- **Música del vídeo 3D:** tres melodías de VenB libres de derechos o tus canciones, que puedes escuchar antes de elegir y empezar desde donde quieras.

## 4.34

- **VenB móvil, todas las rutas con su miniatura animada:** en Mis rutas, eventos y propuestas, el track se dibuja solo sobre el mapa, con su perfil. La dibuja el móvil: sale también en las rutas que ya tenías, en las creadas en el móvil y sin cobertura, y ya no hace falta generar un vídeo. Los vídeos guardados con versiones anteriores se borran del móvil para dejar sitio.
- **VenB móvil, colores más suaves:** botones y cabeceras en tonos pastel, con el texto oscuro.
- **VenB móvil, el logotipo del promotor abre su web**, en las listas y con la ruta abierta.
- **VenB móvil, cabecera más limpia:** se quita el botón «Volver a la web»; el icono de VenB abre vivirenbici.es.
- **Ruta para una web, sin `.htaccess`:** la carpeta de la ruta lleva en su lugar `movil.php`, que funciona en cualquier alojamiento con PHP sin configurar nada. Lo usa VenB móvil en los móviles Android en los que la página no puede pasarle la ruta. Para una ruta ya publicada, genérala y súbela de nuevo. En WordPress, la carpeta de rutas no debe estar dentro de `wp-content/uploads`.
- **Track y perfil animado:** el vídeo es ya solo para tus montajes o para publicarlo. Si lo generas en MP4, sigue yendo en la carpeta de la ruta para una web.

## 4.33

- **VenB móvil, abrir una ruta desde la web de un promotor:** en Android, con VenB móvil instalada, la aplicación podía abrirse sin recibir la ruta y sin decir nada. Ahora la lee directamente de esa web, con su vídeo, y si no puede, explica cómo guardarla con el archivo de la ruta.
- **Ruta para una web:** para que funcione en una ruta ya publicada, genérala y súbela de nuevo, con sus ficheros `ruta.json` y `.htaccess`. Si el servidor no admite `.htaccess`, `LEEME.txt` explica qué pedir al alojamiento.

## 4.32

- **VenB móvil, el vídeo en Mis rutas:** si la ruta trae su vídeo animado, se guarda con ella y se ve en bucle en **Mis rutas**, también sin cobertura, como en los eventos y las propuestas. Si no lo trae, no sale nada en su lugar. Una ruta que ya tenías en el móvil hay que guardarla de nuevo.
- **Ruta para una web:** el botón **Llevar en el móvil** envía también el vídeo en MP4, si lo generaste. En una ruta ya publicada, genérala y súbela de nuevo.
- **VenB móvil, corregido:** en una ruta a la que le faltaban imágenes del mapa, el botón **Abrir** proponía borrarla y **Borrar** no hacía nada.

## 4.31

- **Aspecto nuevo:** fondo azul verdoso oscuro, con el logotipo difuminado detrás, y tarjetas claras con letra más compacta (IBM Plex Sans Condensed, incluida en el programa). Es el mismo con el tema claro o el oscuro del sistema.
- **Todas las tarjetas con título se pliegan** con su triángulo, en todas las páginas, y VenB recuerda cómo las dejaste. Los avisos siguen siempre a la vista. Si al guardar falta un dato en una tarjeta plegada, se despliega sola.
- **VenB móvil, los mismos colores:** los bloques de rutas conservan su color, en un tono que se distingue mejor del fondo nuevo.
- **VenB móvil, plegar:** Mis rutas y Rutas propuestas se pliegan con el triángulo de su cabecera, y el móvil lo recuerda.
- **VenB móvil, la hoja ⏱ Plan, en cuatro bloques:** el plan (hora de salida y velocidad de la ruta), en ruta, tiempo y recorrido, y la ruta (editar, GPX, compartir, infografía, Garmin Connect).
- **VenB móvil, 📍 Estoy aquí:** toma tu posición sin salir de la hoja del plan.
- **VenB móvil, cambiar la velocidad en ruta:** vale para lo que queda, desde donde estás; antes cambiaba también lo ya hecho. **↺ Restablecer el plan original** deshace el recálculo, la velocidad y la salida adelantada.

## 4.30

- **VenB móvil, recalcular en ruta:** si vas adelantado o retrasado, el botón **↻ Recalcular desde aquí** (en la hoja de **⏱ Plan**) cuenta el resto del plan desde donde estás y a la hora que es, con las mismas velocidades y paradas, y dice la nueva hora de llegada y la que tenías. **Volver al plan inicial** lo deshace. Si estás en un punto con parada, pregunta si ya la has hecho. También actualiza la previsión del tiempo con las horas nuevas; sin cobertura, lo hace sola al recuperarla.
- **VenB móvil, cierres de los brevets:** la hoja del plan avisa de todos los controles a los que llegarías fuera de cierre, no solo del próximo. Los cierres no cambian al recalcular.
- **Cierre del mes, bici de cada salida:** al cambiarla, la página ya no se recarga ni se cierra la lista de salidas: se actualizan solo los km y puedes seguir con la siguiente. Lo que hayas escrito en las casillas se conserva.
- **Cierre del mes, Meses anteriores:** la lista enseña los 12 últimos meses; los demás siguen ahí, desplazándola.

## 4.29

- **VenB móvil, solo la ruta que abres:** con una ruta abierta, el mapa ya no enseña las demás guardadas (salían en morado, con sus horas). Para verlas juntas sigue el botón **🗺 Ver todas en el mapa**, debajo de Mis rutas.
- **VenB móvil, tiempo en el mapa:** cada rótulo va unido con una línea a su punto exacto del track y procura no tapar otros tramos. Donde la ida y la vuelta pasan casi juntas, lleva también la hora de paso. Antes, con el mapa alejado, uno de la vuelta podía parecer de la ida.

## 4.28

- **Track y perfil animado (vídeo), con el dibujo de VenB móvil:** trazo y letra mayores, un punto rosa que avanza y nombres que no se pisan ni se salen. Además de cuadrado, puede ser **horizontal** (16:9) o **vertical** (9:16), a 720 o 1080 px y a 30 o 60 imágenes por segundo. Si no eliges nada, sigue siendo cuadrado, de 720 px y 30 imágenes/s.
- **Vídeo, si falla el mapa de fondo:** antes se interrumpía la generación del plan; ahora lo avisa y los demás documentos se terminan. Si el servidor del IGN no responde, ya no pone otro mapa sin decirlo. En rutas de fuera de España, el fondo ya no puede salir en blanco.
- **Opciones del vídeo:** al abrir un plan que ya tenía marcado el vídeo, sus opciones quedaban ocultas.

## 4.27

- **Página interactiva, «Llevar en el móvil» mejor explicado:** en el ordenador, al pasar el ratón por el botón, un rótulo cuenta para qué sirve VenB móvil: saber dónde estás, los siguientes controles y cómo vas de tiempo, también sin cobertura. Aclara que no registra el track. Para verlo en una ruta ya publicada, genérala y súbela de nuevo.
- **VenB móvil, antes de la hora de salida:** el plan ya no da adelantos ni retrasos. Dice a qué hora empieza la ruta y cuánto falta, y pregunta si quieres empezar ya, también si estás a mitad de la ruta. En los brevets, los cierres siguen contando desde la hora oficial.
- **VenB móvil, «Próximos puntos en la ruta»:** una tarjeta con los tres puntos siguientes, el próximo control y, siempre, el final.
- **VenB móvil, velocidad media:** se cambia junto a la hora de salida y recalcula las horas de paso; un botón devuelve la original.
- **VenB móvil, tiempo previsto:** un mapa sencillo del recorrido con el cielo, la hora y la temperatura en cada sitio, sin desplegar la previsión. El **PDF del tiempo** y la infografía sencilla se abren en el lector de PDF, no en el diálogo de impresión.
- **VenB móvil, recorrido animado:** el track se dibuja solo sobre el mapa, con el perfil y los puntos con su nombre, en cualquier ruta guardada.
- **VenB móvil, compartir por WhatsApp:** un mensaje con un enlace que abre la ruta, con tu hora de salida y tu velocidad, y las instrucciones para enviarla como archivo.

## 4.26

- **Fichas de club con fondo claro:** si el color de fondo es blanco u otro muy claro, el logotipo va en color y los textos (hora, texto del QR, descripción, texto grande del pie y créditos), en oscuro. Antes iban siempre en blanco y no se veían. Un logotipo blanco va en oscuro sobre esos fondos. La vista previa de **Ajustes > Perfiles de club u organizador** lo muestra igual. Las fichas con fondo oscuro no cambian.
- **Créditos con enlace:** en los PDF, en los perfiles en SVG y en las páginas web, el club u organizador abre su página web, y VenB, altimetrias.net, OpenStreetMap, OpenTopoMap, el IGN y Open-Meteo, la suya. También se puede pulsar el logotipo del club. Vale para los mapas, la infografía, las fichas, los perfiles de puertos, el tiempo previsto, la página interactiva, la ficha web del puerto y VenB móvil.
- **Perfiles de puertos:** las notas del pie van una por línea, en la ficha web y en los PDF, y la ficha en PDF lleva también el nombre del club junto a su logotipo.

Para ver los cambios en documentos ya hechos, genéralos de nuevo.

## 4.25

- **Club u organizador, más a la vista:** en **Opciones de los mapas**, el desplegable **Marca de los documentos** pasa al primer lugar y va remarcado. Está también al principio del bloque **Ficha de club**. Los dos cambian a la vez y, al elegir, un aviso recuerda con qué marca se generarán todos los mapas. Debajo del desplegable de la ficha, el botón **Dar de alta un club nuevo** abre el formulario de Ajustes en otra pestaña; al volver, el club ya está en la lista.
- **Tiempo previsto (PDF):** las rutas que terminan entre las 23:00 y la medianoche ya no muestran el aviso falso «Sin previsión (más allá de 16 días)», y su último tramo sale con temperatura, viento y lluvia.

## 4.24

- **Ficha básica:** al generar la ficha «versión club» sale también una versión sencilla en otra hoja A4 (PDF y PNG), con el logotipo del club en color, el mapa con el track en un trazo rojo, la distancia, el desnivel, la pendiente máxima y el perfil. La salida, los controles y el final llevan su nombre en negrita en el mapa y en el perfil, y los puntos de paso, en letra normal, separados al menos 5 km, y el mapa marca con flechas el sentido de la marcha. El perfil indica la altitud de la salida, del final, de los puntos más alto y más bajo y de otros puntos. Con **Ficha básica sin rótulos** sale solo con los trazos. La ruta para una web la lleva también: se descarga con el botón **Ficha básica (PDF)** de la página y desde el menú **Descargar** de la cabecera.
- **Tiempo previsto (PDF):** en el mapa, cada hora de paso lleva al lado la temperatura y el icono del cielo («10:45 12° ☀»).

## 4.23

- **VenB móvil, colores de la pantalla de rutas:** **Mis rutas** en azul, **Próximos eventos** en rojo y el botón **Cargar tu propio track** en verde.

## 4.22

- **Ficha de club y cabecera web, con los puertos de Perfiles de puertos:** si has analizado los puertos de la ruta, la ficha, su texto, la puntuación y la cabecera para la web usan los marcados en ese análisis, con tus cambios de pie y cima. Si no, se buscan con el mismo método y el mismo modelo del terreno. Antes se detectaban aparte y podían no coincidir. La cabecera cuenta solo los que puntúan (de 3.ª o más), como la ficha. Las fichas ya hechas cambian al volver a generarlas.
- **Perfiles de puertos:** botón **Volver a detectar los puertos**, para empezar de cero sin borrar el análisis. Guarda una copia de la lista anterior.
- **VenB móvil:** el grupo **Mis rutas** pasa a color rojo.
- **Lista de eventos y propuestas para la web:** en fichas en vez de tabla, más fácil de leer en el móvil.

## 4.21

- **VenB móvil, pantalla de rutas más clara:** cada grupo va en un panel con sombra y cabecera de color, con el número de rutas: **Mis rutas** (verde, con la marca «✓ En el móvil»), **Próximos eventos** (azul), **Rutas propuestas** (ocre) y **Eventos pasados** (gris, al final y plegado). Los botones de arriba llevan el color de su grupo, y los textos secundarios son más oscuros. En pantallas estrechas, la cabecera ya no se desborda cuando sale **Instalar**.
- **VenB móvil, eventos y propuestas:** se quita el botón **Ver**, que abría una página pensada para pantallas grandes. Si la ruta no tiene infografía ni ficha, queda el enlace **Ver en la web**.

## 4.20

- **VenB móvil, eventos y propuestas en el móvil en vertical:** los botones de cada ruta (Ver, Infografía, Ficha, Guardar) son algo más pequeños y pasan a otra línea si no caben, en vez de meterse debajo del vídeo de la ruta. El vídeo queda un poco más separado y, en pantallas estrechas, algo más pequeño.

## 4.19

- **Infografía y ficha de club, para descargar en todas partes:** la ruta para una web lleva también la ficha «versión club», si se generó. Las dos se descargan desde la página de la ruta (botones **Infografía (PDF)** y **Ficha de club (PDF)**, y el menú **Descargar** de la cabecera), desde VenB móvil (en la hoja de **⏱ Plan** y en la lista de eventos y propuestas) y desde la página de eventos y propuestas.
- **Puertos del texto de la ficha y de la cabecera web:** se cuentan sobre el track completo, como en la tabla de la ficha. Antes, con el perfil reducido, podían salir distintos («1 de 2.ª» en el texto y 2 de 3.ª en la tabla).
- **Ruta para una web:** los ficheros del ZIP llevan permisos de lectura para todos. Con algunos administradores de archivos (Plesk), la página daba «prohibido» (error 403) al descomprimirla en el servidor.

## 4.18

- **El nombre del plan se guarda al escribirlo**, sin esperar a «Generar». Volver a analizar la ruta o cambiar los puntos ya no lo cambia por el del GPX, ni en la página ni en la lista de planes. Los documentos ya generados conservan el nombre anterior hasta que se vuelvan a generar.
- **Ficha «versión club» con logotipos de colores:** si en blanco el logotipo quedaría como una mancha sin dibujo (un escudo de colores dentro de un disco), la ficha lo lleva en color. En Ajustes, debajo de cada logotipo se ve tal como irá en la ficha.

## 4.17

- **VenB y VenB Rutas:** el número de versión sale en la cabecera, junto al nombre.
- **Infografía de rutas que pasan dos veces por el mismo sitio** (ida y vuelta por el mismo tramo, o salida y final en el mismo punto): cada paso lleva su caja, una a cada lado del track. Si la ruta va en el sentido de las agujas del reloj, la ida queda a la izquierda de la marcha y la vuelta al otro lado; en el sentido contrario, al revés. Si así no caben en una hoja, los pasos por el mismo sitio comparten una caja antes de partir el mapa en dos.

## 4.16

- **VenB móvil:** el número de versión sale en la cabecera, junto al nombre.

## 4.15

- **Todas tus rutas en el mapa de VenB móvil:** con una ruta abierta, las demás de Mis rutas salen también en el mapa, en morado y más finas; al tocar una, su nombre y **Abrir**. Con hora de salida y previsión consultada, llevan sus rótulos de hora y tiempo. **🗺 Ver todas en el mapa** las enseña juntas, sin abrir ninguna.
- **Enviar la ruta a Garmin (experimental):** en VenB, **⌚ Enviar a Garmin Connect** guarda la ruta con sus waypoints como recorrido en tu cuenta y la manda a los dispositivos que elijas de los que tengas en ella. En VenB móvil, el mismo botón comparte el GPX con la aplicación de Garmin Connect. Los nombres de más de 15 letras, que Garmin no admite, salen con uno más corto propuesto que puedes cambiar.
- **⏱ Plan de VenB móvil:** los tres próximos controles, con su km, la distancia que falta, el tiempo previsto y la hora de llegada (y el cierre, si queda menos de una hora de margen). Al llegar al final, la ruta queda terminada, con el tiempo total real y la diferencia con el plan. Los km de asfalto y de pistas o senderos van en filas, con el mismo dibujo que en el mapa.
- **Instalar VenB móvil:** el botón **Instalar** se ve siempre que no esté instalada; si el navegador no la instala solo (iPhone, iPad, Firefox, Vivaldi, dentro de WhatsApp…), explica los pasos. En el iPhone, icono propio a su tamaño y pantalla completa.
- **Próximos eventos, eventos pasados y rutas genéricas:** VenB móvil y la página de propuestas separan las rutas publicadas en esos tres grupos.
- **Ruta para una web:** eliges el nombre de la carpeta, y VenB avisa si lleva espacios, tildes u otros caracteres con los que la ruta no aparecería en la página de eventos ni en VenB móvil.
- **Track y perfil animado sobre el mapa:** dos fondos nuevos para el vídeo, el mapa de la zona y la ortofoto.
- **Servidor de OpenStreetMap propio (Ajustes > Planificador):** opcional, para usuarios avanzados con su propio servidor de Overpass. Vacío, los públicos, como siempre.
- **Mejor trato a los servidores de OpenStreetMap:** si uno responde que hay demasiadas consultas, VenB y VenB móvil lo dejan descansar al menos 30 segundos; entre consultas hay una pausa, y no se insiste con un servidor que ha vetado la conexión. Una respuesta con error ya no se guarda como si la zona estuviera vacía.
- **Hojas de ruta en PDF:** se leen las que cuentan las horas de control pasada la medianoche («24:12», «43:08»), las que llevan km total y parcial, y las que no dan las horas del final (se usa el cierre del reglamento). Los nombres ya no arrastran la carretera ni las flechas («Villamanrique de Tajo M326»).
- **Corregido:** en Perfiles de puertos, tras «Guardar cambios y recalcular», en Firefox los puntos podían salir descolocados hasta guardar otra vez.
- **VenB móvil:** al volver a Mis rutas, «Seguirme» queda desmarcado.

## 4.12

- **Ficha de club con hora de salida:** una ruta exportada como ficha de club con «Salida» marcada sale con su fecha y hora en Eventos y propuestas de VenB móvil, y la app la toma como hora de salida (antes, las fichas de club iban siempre sin hora). No hace falta volver a generar las rutas ya publicadas.

## 4.11

- **Firme en el mapa:** los tramos de tierra van con dos bordes marrones a los lados del track, del color de la franja del perfil, y los de asfalto con una línea discontinua blanca, como la raya de una carretera (antes, la discontinua iba en la tierra).
- **Viento con el norte arriba:** las flechas del viento de la tabla, del panel de cada punto y de los PDF van siempre con el norte arriba, como el mapa; el color sigue diciendo si sopla de cara, de costado o a favor.
- **Flechas de sentido** también en la infografía y en el mapa del tiempo previsto; más grandes en la página interactiva y en VenB móvil.
- **Ficha de club:** la leyenda ya no tapa el mapa (va en la columna del texto).
- **VenB móvil:** el PDF del tiempo lleva de fondo el mapa guardado con la ruta (también sin conexión); «Infografía» abre la de VenB de escritorio si la ruta la trae (se guarda en el móvil); una ruta guardada desde Eventos y propuestas y desde «Llevar en el móvil» de su página ya es la misma, no dos; la fila de la propuesta lleva el logo del promotor.

## 4.10

- **VenB móvil crea rutas:** **Cargar tu propio track** abre la pantalla de carga de rutas: eliges un track (GPX) y, si quieres, la hoja de ruta (XLSX, ODS o CSV con las columnas Control, Ubicación y km, y Cierre si la trae), y la aplicación calcula, sin servidor y en el propio móvil, el desnivel y la hora de paso por cada punto con el mismo método que el Planificador. Eliges el nombre, el tipo (ruta libre o BRM, con los cierres del reglamento), la hora de salida, el ritmo (velocidad media en movimiento o tiempo objetivo con paradas) y la parada en los controles, y añades puntos **tocando el track en el mapa** (o escribiendo su km), y los cambias o quitas (km, nombre, tipo, control y parada). Sin hoja, los waypoints del GPX son los puntos, con su tipo (agua, comida, cima, peligro…) si lo traen. La ruta se guarda y se usa como las demás, también sin cobertura, y se puede volver a editar (**✎ Editar la ruta**, en ⏱ Plan). La altitud es la del GPX (si no la trae, la de Open-Meteo); las hojas de organizador en PDF siguen siendo cosa de VenB de escritorio.
- **GPX con waypoints y compartir la ruta desde el móvil:** en ⏱ Plan, **⬇ GPX con waypoints** (el track con todos los puntos, con los tipos de Garmin Connect, para el ciclocomputador) y **↗ Compartir la ruta** (el archivo `.venb.json`, para pasarla a otro móvil), en cualquier ruta guardada.
- **Pantalla de rutas en tres bloques:** bajo el título, los botones **Rutas guardadas**, **Rutas propuestas** y **Cargar tu propio track**. Debajo, **Mis rutas**; **Eventos y propuestas**, las rutas de la carpeta de propuestas de la web (los eventos por fecha, después las rutas sin fecha; cada una con **Ver**, **Guardar** y su vídeo si lo trae), que se listan solas al subir la carpeta de una ruta; y al final las rutas recomendadas de vivirenbici.es.
- **Abrir un track con VenB móvil (Android):** con la aplicación instalada, **Compartir > VenB móvil** desde WhatsApp, el correo o Descargas abre la carga de rutas con ese GPX (antes, solo archivos `.venb.json`). En el iPhone no se puede: se elige el GPX desde **Cargar tu propio track**.
- **Ruta para una web con vídeo:** si generaste el vídeo de la ruta en MP4, va también en el ZIP, junto a la página.
- **Track y perfil animado:** el vídeo de la ruta pasa a llamarse así y sale aparte, debajo de las opciones de los mapas, con sus opciones al marcarlo. Los títulos largos se reducen hasta caber.
- **Ficha «versión club» más limpia:** flechas de sentido e iconos de los puntos y servicios más pequeños, para que no tapen el track.
- **De día y de noche:** con hora de salida, los tramos que se recorren entre el ocaso y el orto salen sombreados en el perfil de la página interactiva, de VenB móvil y del documento del tiempo, con una 🌙 en la hora de llegada de la tabla; el mapa del documento del tiempo marca dónde anochece y amanece.
- **Firme (asfalto o tierra):** VenB consulta en OpenStreetMap el tipo de vía de cada tramo. En la página interactiva y en VenB móvil, la tierra va con una línea discontinua sobre el track y en una franja bajo el perfil, con los km de cada tipo. La información del firme sale de OpenStreetMap y puede estar incompleta; si el servidor no responde, la ruta sale sin firme.
- **Flechas de sentido** en el mapa de la página interactiva y de VenB móvil, a cualquier zoom.
- **El viento, más claro:** en la página interactiva, tras consultar el tiempo, flechas del viento sobre el mapa (más grandes cuanto más fuerte, de color según sople de cara, de costado o a favor; se pueden ocultar); en VenB móvil, flechas más grandes en los rótulos. En el documento del tiempo, el viento del mapa son flechas en una rejilla con una de referencia de 10 km/h, que ya no se confunden con las curvas de nivel. La tabla punto a punto sale plegada.
- **El cielo:** iconos de sol, nubes, lluvia, tormenta, niebla o nieve a lo largo de la ruta sobre la temperatura del documento del tiempo y en el resumen de la previsión; «Sin lluvia prevista» va en un recuadro con el cielo más repetido.
- **VenB móvil imprime:** **🖨 PDF del tiempo** (en el tiempo previsto, con hora de salida y dentro del alcance de la previsión: el mismo documento que en el escritorio, con el mapa sin fondo) e **🖨 Infografía (PDF)** (en ⏱ Plan: cifras, perfil con los puntos, noche y firme, y la tabla de paso). Se guardan con «Guardar como PDF» del diálogo de impresión.
- **Contador anónimo de VenB móvil:** al abrirse cuenta una apertura (y una instalación la primera vez), por mes, sin guardar nada del móvil ni la dirección IP; las cifras solo se ven en la página de descargas de vivirenbici.es.
- **Página de la ruta:** el nombre «Club u organizador» enlaza con su gestión en la Configuración, y los documentos de abajo van en dos columnas.

## 4.06

- **«VenB en ruta» pasa a llamarse «VenB móvil».** Es la misma aplicación, en la misma dirección: las instalaciones y las rutas guardadas siguen funcionando.
- **VenB móvil avisa de las versiones nuevas:** cuando se ha descargado una versión nueva, un aviso arriba («Hay una versión nueva: toca para usarla») la pone en marcha sin cerrar la aplicación. Enseña además su versión al pie de la pantalla de rutas.
- **Ortofoto en VenB móvil:** el botón 🛰 del mapa cambia el fondo a la ortofoto del IGN (solo España), que se descarga en directo y solo de la zona que se ve, así que necesita cobertura. Se guardan solo las últimas imágenes vistas, para cortes breves; sin cobertura vuelve el mapa guardado con la ruta.
- **Tramos de ida y vuelta:** cuando la ruta pasa varias veces por el mismo sitio, «Dónde estoy» decide mejor cuál es: por la posición anterior solo si es evidente, si no por la hora del plan y, si tampoco está claro, preguntando («¿Por dónde vas?») y recordando la respuesta. En ⏱ Plan se puede cambiar de pasada con un toque.
- **Perfil ampliable en VenB móvil:** con dos dedos se amplía y arrastrando se desplaza; ⟲ vuelve a la escala normal. Al tocar un punto del perfil, el mapa va a ese sitio (punto amarillo, con km y altitud) y tu posición parpadea para distinguirla.
- **Vídeo de la ruta:** salida nueva del Planificador. El track se dibuja solo, con el perfil, los km, el desnivel y los nombres de los controles, para ponerlo en la esquina de tus vídeos: con fondo transparente (WebM y MOV ProRes 4444) o en MP4 sobre verde croma, negro (fusión «Pantalla») u otro color; recorrido de 6, 10 o 15 segundos más 3 de pausa. Necesita ffmpeg (en Windows lo instala VenB).
- **Resumen de una actividad animado:** al abrirlo (Histórico y Brevets), el recorrido se dibuja solo en el mapa, el perfil se sombrea hasta el punto y se ven los km y el desnivel acumulado. Al pasar el ratón por el perfil se para donde esté; «▶ Repetir» vuelve a empezar.
- **Perfil de puertos en perspectiva, estilo Tour:** salida nueva de Perfiles de puertos, como los perfiles de las etapas del Tour: la subida vista un poco desde un lado y desde arriba, con el frente amarillo, la carretera encima con su línea discontinua blanca y la base con los kilómetros, las dos del color de la pendiente de cada tramo (PNG y PDF).
- **Página de la ruta más ordenada:** «Documentos» y «Ficha de club» son bloques plegables. En Documentos, tres grupos: **Mapas básicos** (antes «Para imprimir», con el botón **Analizar puertos de la ruta**), **Mapas ilustrados** (ahora con la ficha «versión club» y el vídeo) y **Web y móvil**; debajo, todas las opciones de los mapas juntas. «Ficha de club» aparece solo si se marca la ficha, con el enlace a los perfiles de club.
- **Ficheros generados en filas:** los mapas, en una fila que se desliza con miniaturas que se abren al pulsarlas y botones de descarga (PNG, PDF…) debajo de cada una; debajo, la ruta con waypoints, la tabla, la página interactiva, la web y el móvil. En Perfiles de puertos, una fila por puerto.

## 4.05

- **El tiempo, a la vista en el mapa de VenB en ruta:** con previsión consultada, un rótulo fijo junto a cada punto y, entre dos puntos separados más de 25 km, otros entre medias, con el cielo, la temperatura a la hora de paso, el viento (flecha roja de cara, verde a favor) y la lluvia si es probable. Los rótulos no tapan los iconos de los puntos y, al alejar el mapa, se quitan los que se pisarían. La previsión del móvil se consulta ahora cada 10 km (antes, cada 5 a 25 según la longitud).
- **Botones también al final de la página:** la ruta del planificador y la ficha de puertos repiten abajo los botones de navegación (volver a la ruta, perfiles de puertos, volver al listado), con uno más para subir al principio.

## 4.04

- **Tiempo previsto en las ventanas del mapa:** en la página interactiva y en VenB en ruta, al pulsar un punto o cualquier sitio del track se abre una ventana con el km, la altitud, la hora de paso y el tiempo previsto a esa hora (cielo, temperatura, viento de cara, de costado o a favor y lluvia). Con hora de salida y menos de 16 días por delante, la previsión se consulta sola al abrir la página o la ruta en el móvil; en el móvil, sin cobertura, se usa la última consultada.
- **Ver en Street View:** las mismas ventanas llevan un enlace que abre las imágenes de Google de ese sitio en otra ventana (en el móvil, en Google Maps). Es el enlace público de Google Maps: sin clave, sin registro y sin coste.
- **Perfil 3D de un puerto sobre el mapa:** el suelo ya no es una cuadrícula: es la ortofoto del IGN en perspectiva, sin rótulos, con la subida encima (fuera de España, el topográfico de OpenStreetMap aclarado; sin conexión, la cuadrícula de siempre).

Las rutas ya publicadas o guardadas en el móvil: en **VenB en ruta** no hay que hacer nada (lo nuevo llega con la aplicación); la **página interactiva** de una ruta, en cambio, hay que volver a generarla (y, si está en una web, volver a subirla) para que tenga las ventanas nuevas.

## 4.03

- **VenB en ruta: botón «Volver a la web»** (rojo, junto al logo), para volver a la web desde la que se abrió la aplicación (si no se sabe, a vivirenbici.es).
- **Logotipo en blanco de la ficha «versión club»:** un logotipo de figuras sueltas de dos colores (como el de VenB, con letras rojas y negras) ya no pierde las de un color: todo pasa a blanco. La separación por tonos queda para los logotipos en los que un color se dibuja sobre otro (un escudo).
- **Infografía de rutas circulares:** en algunas rutas circulares el sentido se detectaba al revés, las cajas daban la vuelta al mapa en el sentido contrario y quedaban lejos de su punto, y la infografía se partía sin necesidad en dos hojas (ida y vuelta). Ahora sale en una sola hoja, con las cajas en el orden de la ruta.
- **Perfil 3D de un puerto:** el primer y el último punto llevan su nombre (el que hayas puesto al pie y a la cima) en lugar de «Pie» y «Cima», que además se montaba sobre el nombre de la cima. Los rótulos ya no se pisan entre sí ni invaden la cabecera: si no caben encima del punto, se apartan y una línea los une a él; los «km» que chocarían con un nombre se omiten y todos llevan un borde blanco para leerse sobre la cortina.
- **Subtítulo propuesto de un puerto:** una subida que termina en un pueblo ya no sale «Desde» ese mismo pueblo.
- **Ficha A4 de un puerto:** los nombres de los puntos van sobre un fondo blanco, para que no se mezclen con los rótulos del mapa, que a menudo repiten el mismo nombre al lado.

## 4.02

- **Tiempo previsto a tu paso (nuevo):** previsión de Open-Meteo (gratuita, sin registro) a la hora a la que pasarás por cada punto: temperatura y sensación térmica, cielo, viento respecto a la marcha (de cara, de costado o a favor) y lluvia, con un resumen. En la **página interactiva**, con **Consultar la previsión** (se rehace al cambiar salida o paradas; en una ficha de ruta, eliges allí la salida). En **VenB en ruta**, en la hoja de ⏱ Plan: desde donde estás, con tu adelanto o retraso; sin cobertura, la última consultada. Y un **documento A4** nuevo, **Tiempo previsto**, con el viento dibujado en el mapa y el track coloreado según te dé de cara o a favor, y debajo temperatura, viento, lluvia y perfil sobre los km. Hay previsión hasta unos 16 días antes; más allá de 3 días es poco fiable.
- **Llevar en el móvil sin configurar el servidor:** el botón de la página de una ruta publicada pasa la ruta directamente a VenB en ruta. Ya no hace falta subir el `.htaccess` (algunos administradores de archivos no lo dejan), así que funciona en cualquier web. En el ordenador, el código QR abre la página de la ruta en el móvil. Las rutas publicadas con versiones anteriores siguen funcionando, pero conviene volver a generarlas y subirlas.
- **Documentos de Generar en cuatro grupos:** Para imprimir (tabla, infografía, ficha «versión club», tiempo previsto), Mapas ilustrados, Web y móvil (página interactiva, Ruta para una web, Llevar en el móvil) y Puertos, con el botón **⛰ Perfiles de puertos de esta ruta** a la vista.
- **Archivo de la ruta con su nombre:** la descarga de **📱 Llevar al móvil** tiene ya en la dirección el nombre de la ruta (`castillo-sierra-ahillos.venb.json`) en lugar de `ruta.venb.json`.
- **Documentos con el nombre de la ruta:** al abrir o descargar un documento del plan (infografía, tabla, mapas, ficha, tiempo previsto…), el fichero lleva delante el nombre de la ruta (`castillo-sierra-ahillos_tiempo_ruta.pdf`), así no se confunden los de varias rutas.
- **VenB en ruta con número de versión:** la aplicación del móvil lleva el número de la versión de VenB (en «Cómo se usa») y cada versión publica también su copia, `VenB-en-ruta-X.YZ.zip`.

## 4.01

- **Generar más rápido con conexión lenta:** al generar, van marcadas por defecto la tabla de tiempos, la infografía y la página interactiva; los mapas ilustrados (Al-Ballut, personal y «Juego de Tronos») van desmarcados, en su propio grupo, porque descargan muchos más datos de OpenStreetMap y con una conexión lenta o el servidor saturado salían incompletos. Sin mapas ilustrados, VenB ya no pide a OpenStreetMap pueblos, castillos, ciudades ni aldeas, que solo usan esos mapas: la infografía sola se genera mucho antes en una zona nueva. Si tenías guardada en Ajustes la selección antigua (todo marcado), pasa a la nueva; las rutas que ya tenías conservan lo que marcaste.
- **Casillas de Generar ordenadas:** documentos y mapas ilustrados en filas alineadas, y las opciones de los mapas (rotular localidades, colorear por pendiente, servicios) en su propio recuadro.
- **Navegación entre rutas y puertos:** botones junto al título: en el Planificador, **Ver perfiles de puertos de rutas analizadas**; en Perfiles de puertos, **Volver al listado de rutas**; en los puertos de una ruta, **Volver a la ruta**, **Perfiles de puertos** y **Volver al listado de rutas** (antes solo había un enlace a Perfiles de puertos); en una ruta, **Perfiles de puertos de esta ruta** y **Volver al listado de rutas**.
- **Bajadas en verde:** los tramos en bajada salían del mismo amarillo que los de 0–2 % y no se distinguían. Ahora van en verde, con «Bajada» en la leyenda: en las rutas del Planificador (perfil de la infografía, track coloreado por pendiente y perfil de la página interactiva) y en los Perfiles de puertos (perfil, ficha, mapa del puerto, página interactiva y Perfil 3D, que antes las ponía en gris).
- **📱 Llevar al móvil:** recuerda que, si mandas la ruta a otra persona, le envíes también el enlace de la aplicación (sin ella, el archivo no se abre).
- **VenB en ruta:** hora de salida con desplegables (DD/MM/AAAA HH:MM); lejos del track (más de 500 m), dice la distancia al track en lugar de los km y no da adelanto ni retraso; avisa si la salida guardada es de otro día y cuando la ruta pasa varias veces por el mismo sitio; se actualiza entera de una vez y, si no arranca, lo dice y ofrece reiniciarla sin borrar las rutas; cómo cerrarla, en «Cómo se usa». (La aplicación vive en la web: estos cambios ya están en el móvil de quien la usa.)

## 4.00

- **Ficha «versión club» (nuevo):** un cartel A4 de la ruta, inspirado en los de los clubes, con el logotipo del club en blanco y sus colores: número de etapa, hora y fecha, tipo de ruta, km, desnivel, dificultad, tiempo estimado, velocidad media, puertos puntuables (de categoría Especial a 3.ª, con sus puntos si el club los tiene), código QR del track, perfil con los puntos y los puertos, texto de la ruta, mapa con leyenda y flechas de sentido (personal, Al-Ballut, «Juego de Tronos», IGN u OpenStreetMap) y, al pie, bandera (España, comunidades y ciudades autónomas, varios países o la que subas) y un texto grande. Todo lo que no sale del plan es opcional.
- **Perfiles de club en VenB y en VenB Rutas:** VenB completo tiene también **Ajustes > Perfiles de club u organizador** y el selector **Club u organizador** al generar. Cada perfil guarda ahora los colores de la ficha (fondo y acento) y los puntos por categoría de puerto. Los logotipos se guardan sin márgenes y con 1.024 píxeles de lado como mucho, con una **versión blanca** sobre transparente (vista previa sobre el color del club y botón **Invertir la versión blanca**). Los perfiles anteriores se adaptan solos al abrir Ajustes (el logotipo tal como se subió se conserva).
- **Página interactiva para el móvil:** **Ver mapa en grande** (mapa y perfil a toda la pantalla, con botones grandes; «atrás» del móvil la cierra), **Infografía (PDF)** (aviso si has cambiado salida o paradas: la infografía es la del plan original) e **Imprimir mi versión** (A4 con tus cambios; «Guardar como PDF»).
- **VenB en ruta (nuevo):** aplicación para el móvil que se instala desde el navegador, sin tienda ni registro, y funciona **sin cobertura**. Guarda cada ruta con su mapa a lo largo del track (hasta el nivel de calles) y su perfil. **📍 Dónde estoy** sitúa tu posición en el mapa y en el perfil, con km hechos y que faltan, altitud y metros subidos y por subir; **⏱ Plan** cambia de color (verde en plan, rojo con más de 5 min de retraso o sin margen en el próximo control) y abre el próximo punto, la hora de llegada y, en un brevet, el cierre y el margen; **Seguirme** actualiza la posición cada 10 s. Avisa cuando está **lista para usarse sin cobertura** y ayuda con el permiso de ubicación. La posición no sale del móvil. Es una sola aplicación, publicada en `vivirenbici.es/uploads/rutas/app/`, que lee las rutas de cualquier web.
- **📱 Llevar al móvil (nuevo), en la página del plan:** código QR para instalar la aplicación y **Descargar el archivo de la ruta** (`.venb.json`), que se abre en la aplicación con **＋ Añadir una ruta** o, en Android, con **Compartir > VenB en ruta**. Hoja de una página para imprimir o repartir: `Llevar_al_movil_VenB.pdf`, en la página de descargas.
- **Ruta para una web:** el ZIP trae el PDF de la infografía junto a la página y, en la carpeta de la ruta, `ruta.json` (los datos para VenB en ruta) y `.htaccess` (permiso para que la aplicación lea la ruta desde otra web; súbelo también: muchos programas de FTP ocultan los ficheros que empiezan por punto). El botón **Llevar en el móvil** de la página abre la aplicación con la ruta; si la web no lo permite, ofrece **Descargar el archivo de la ruta**.
- **Linux, el instalador respeta tus horarios:** si ya existen los temporizadores de la descarga de Garmin (`garmindb.timer`) o del aviso semanal (`venb-aviso.timer`), no los vuelve a escribir. Antes, cada actualización devolvía la descarga a diaria a las 23:30 aunque la hubieras cambiado.
- **Página interactiva, botones en dos filas:** arriba **Volver a…** (cuando se abre desde otra web) y **Llevar en el móvil**; debajo, el GPX, el mapa en grande, la infografía y la impresión.
- **Perfiles de puertos más finos:** en España, el perfil sale del modelo del terreno de 5 m del IGN (LiDAR), cada 10 m: sin las ondulaciones falsas de las carreteras de ladera. El **desnivel** es ahora la subida acumulada (con el neto, cima menos pie, aparte). Si el tramo empieza bajando o sigue después de la cima, el pie y la cima se colocan solos en el punto más bajo y en el más alto.
- **Ficha web del puerto (nuevo):** una página para publicar cada puerto, con la estructura de las de vivirenbici.es: descargas arriba (ficha y mapa topográfico, ilustración y track), datos, perfil, ficha con el mapa del IGN e ilustración.
- **Mapas personal y «Juego de Tronos» con lugares reales:** pueblos y cortijos en su sitio, símbolo de puerto en las cimas y, en los de un puerto, más detalle del Nomenclátor del IGN (arroyos, parajes, collados, fuentes).
- **PDF más ligeros:** infografías, fichas y mapas se comprimen al generarlos (de unos 10 MB a 1 MB, sin diferencia visible), si está instalado Ghostscript. Se puede desactivar en **Ajustes > Planificador**.
- **Ruta para una web, más completa:** el ZIP trae también el track, los mapas en PDF y `cabecera.html`, un bloque con los datos de la ruta y los botones **Mapa interactivo**, **Descargar** y **Subidas de la ruta** para ponerlo encima de la ruta en tu página.
- **Ficha «versión club», rellenada sola:** al elegir el club, cambiar el nombre o la salida, VenB propone el texto de la ruta (salida, km, desnivel, puertos puntuables y final), la dificultad, la puntuación, el pie («Calendario 2027»), la dirección del QR y los colores del club; lo que escribes tú no se toca, y **Volver a lo sugerido** lo recupera. Recuerda lo último usado con cada club. En **Más opciones**: la palabra de la etapa, el texto junto al QR, ocultar el tiempo, la velocidad o los puertos y otros colores. Corregidos: decimales con coma en los puertos, leyenda de servicios dentro del mapa, atribución completa y los mismos colores de tipo de punto en el perfil, el mapa y la leyenda.
- **Perfiles de puertos, tramos del perfil:** **Tramos del perfil** elige la longitud de los bloques de color: automática (200 m en puertos de menos de 3 km, 500 m hasta 6 km y 1 km en los demás), 1 km, 500 m o 200 m. El coeficiente y las máximas no cambian. La página interactiva de un puerto tiene los botones **1 km · 500 m · 200 m** y su perfil ya no empieza en 0 m (se veía plano).
- **Perfil 3D (experimental):** la subida en perspectiva, con el color de la pendiente cada 100 m y las bajadas en gris; punto de vista y exageración de la altura automáticos. Como documento al generar o con **Ver en 3D (experimental)** junto al perfil de cada puerto.
- **Bicis, cambiar de mes:** **‹ Mes anterior** y **Mes siguiente ›** encima del mes, y **Meses anteriores** (antes, Registros mensuales) justo debajo, con todos los meses. Tarjeta **Cierres de mes** en Informes.
- **Ciudades en los mapas ilustrados:** las capitales y ciudades junto a la ruta (Burgos, Palencia…) no salían nunca, porque solo se pedían pueblos; ahora salen, con un dibujo y un rótulo mayores. En rutas extensas (como un BRM 1000) tampoco salían los pueblos cercanos: corregido. La primera vez en una zona ya descargada, VenB hace una consulta corta más por zona. En rutas extensas no se rotulan como gran sierra los montes sueltos que el IGN llama «Sierra de…», y una comarca con el nombre repetido (Tierra del Vino) sale una sola vez.
- **«Final» en lugar de «Meta»** en los textos del Planificador, los documentos y el manual.
- Dependencia nueva: `segno` (códigos QR), que el instalador añade solo.

## 3.63

- **Perfiles de puertos, elegir en el mapa:** junto al pie, la cima y cada punto de paso hay un botón 📍 que abre el mapa, como en la Previsión del Planificador, con el tramo del puerto resaltado. Pulsas cerca del track y se marca el punto más cercano con su km; un punto nuevo sin nombre toma el de la localidad.
- **Iconos en el tipo de punto:** el desplegable de tipo de los puntos de un puerto muestra el icono de cada tipo (☕ Café, ⛰️ Puerto, 🏘️ Población…), igual que en la Previsión.

## 3.62

- **Perfiles de puertos (nuevo):** en **Planificador > Perfiles de puertos**, sube un GPX o elige una de tus rutas, y VenB detecta las subidas, calcula su coeficiente de dificultad (método de altimetrias.net, por km y cada 100 m) y su categoría (4.ª, 3.ª, 2.ª, 1.ª o Especial), con la pendiente máxima en 1 km y en 100 m. Para cada puerto, puedes revisar sus puntos y generar una ficha A4 con mapa y perfil, el perfil suelto, el GPX con waypoints, la página interactiva (sin tiempos) y los mapas ilustrados. En VenB Rutas, con la marca del club elegido. Desde la página de un plan, **⛰ Perfiles de puertos de esta ruta** abre el análisis de su track.
- **Página interactiva, cabecera nueva:** es un panel con el club u organizador destacado arriba (logotipos, nombre en grande y un botón a su web que se abre en otra pestaña). Debajo van el nombre de la ruta, el subtítulo y las cifras principales en tarjetas, y los botones **Descargar GPX con waypoints** y, si está insertada en otra web, **Ver a pantalla completa**. La referencia a VenB pasa al pie. Ya no se monta nada sobre el título cuando la web la muestra a todo lo ancho.
- **Nombres de los puntos también en el perfil** de la página interactiva. La casilla pasa a llamarse **Ver los nombres de los puntos** y explica qué hace.
- Las páginas ya publicadas en una web conservan la cabecera anterior hasta que se generen de nuevo y se vuelvan a subir.

## 3.61

- **Puntos en el mapa interactivo:** cada punto lleva el icono de su tipo (⛰️ puerto, 🏘️ población, ☕ café…) y su nombre al lado. La casilla **Nombres de los puntos** los oculta; sin ella, el nombre aparece al pasar por encima. Si la llegada está en el mismo sitio que la salida, se ve la salida y un solo nombre.
- **Iconos en el perfil:** en la página interactiva, la infografía y los tres mapas ilustrados, los puntos con tipo aparecen en una fila sobre el perfil, con su kilómetro debajo («km 42,8») y una línea hasta el eje. Si dos se tocan, uno sube una fila. La salida y la llegada no llevan icono: son los extremos del perfil.
- **Líneas cada 10 km:** el perfil lleva líneas verticales cada 10 km (cada 50 km en rutas de más de 300 km y cada 100 km en las de más de 1.000 km), y los km del eje coinciden con ellas.
- **Orientación de la hoja:** en Generar, **Orientación de la hoja (infografía y mapas)**: automática, según la forma de la ruta (como hasta ahora), vertical o apaisada.
- **Corregido:** los mapas personal y «Juego de Tronos» fallaban en rutas sin controles.

## 3.60

- **Página interactiva, trazado exacto:** el mapa dibuja el track con los puntos del GPX original, de modo que las curvas de carreteras y calles salen completas. Antes usaba un punto cada 250 m y las curvas cerradas quedaban cortadas en recta. En las rectas se quitan los puntos que no aportan nada (los que se desvían menos de 1,5 m), para que la página no pese de más. Las páginas ya generadas hay que volver a generarlas.
- **GPX con waypoints, más fiel:** lleva los puntos del GPX original y uno cada 25 m, así que el trazado es exacto y el perfil de altitud conserva su detalle.
- **Página interactiva más compacta:** títulos, texto, botones, tabla y pie más pequeños. El tiempo de parada por defecto en los controles lleva una explicación y solo aparece en las rutas oficiales, con límite, cierres y controles intermedios.
- **Ruta insertada en otra web:** la tabla ya no se sale por la derecha (columnas que se ocultan según el ancho). El ZIP de **Ruta para una web** trae `venb-insertar.js`, que se sube una vez a la carpeta de las rutas: con él, cada ruta ocupa en la página justo el alto que necesita, sin barra de desplazamiento dentro. El código para insertarla ya lo carga.
- **Generar con puntos sin actualizar:** VenB pregunta si quieres actualizarlos y, si aceptas, los actualiza y genera los documentos sin volver a pulsar nada.
- **Sin hora de salida:** la Previsión cuenta el tiempo desde la salida («+H:MM») en lugar de dejar la columna vacía. En los planes nuevos, la velocidad sigue al tiempo deseado desde el principio.
- **«Infografía - Plan de Ruta»:** nombre único de la infografía en el Planificador, los Ajustes, Acerca de y el manual.
- **Ajustes sin huecos:** las tarjetas se encajan sin dejar espacios en blanco entre ellas.

## 3.59

- **Fuera de cierre, solo con retraso real:** el aviso «¡FUERA DE CIERRE!» y el margen en rojo salen solo si llegas más de 5 minutos tarde. Con menos, suele ser cosa del redondeo. Se aplica a la infografía, la tabla de tiempos, la Previsión y la página interactiva.
- **Cierres solo en las pruebas oficiales:** en un recorrido libre, el tiempo deseado es un objetivo. La infografía y la página interactiva dicen «11 min después del objetivo» (o «1:05 h…») en lugar del margen y de «fuera de cierre», sin ensanchar las cajas. La tabla de tiempos, los mapas y la página interactiva hablan de «Objetivo» en lugar de «Cierre» o «Tiempo límite».

## 3.58

- **Planificador, Planificación temporal:** «Datos de la ruta» queda con el nombre y el subtítulo. La salida, el tipo de ruta, la distancia y los tiempos pasan a una tarjeta nueva, **Planificación temporal**, que incluye también las etapas. En **Nueva ruta**, el desplegable **¿Y los horarios?** explica que ahí se decide cómo se temporiza la ruta.
- **Hora en desplegables:** la hora de salida se elige en dos desplegables, horas y minutos de 5 en 5, junto a la fecha y su calendario. Los tiempos objetivo y deseado también van en desplegables, sin escribir ni autocompletar.
- **Sin hora de salida o sin límite:** dos casillas nuevas. **Sin hora de salida concreta**: los documentos cuentan el tiempo desde la salida («+5:40»), también los cierres y los márgenes, y los días son de 24 h («Día 2»). **Sin límite de tiempo**: la hora de paso prevista, sin cierres ni márgenes. Con las dos, los mapas y las infografías salen sin información de tiempo. Se aplica a la Previsión, la tabla de tiempos, las infografías, los mapas ilustrados y la página interactiva.
- **Tiempo objetivo:** en un brevet, una SR o un Super Brevet, el tiempo límite es el del reglamento y ya no se cambia. Para planificar a tu ritmo, pon un **tiempo objetivo** (como mucho, el límite): VenB calcula la velocidad media en movimiento para cumplirlo, descontadas las paradas y los descansos, y los márgenes siguen siendo frente a los cierres oficiales. En un recorrido libre, el tiempo deseado hace lo mismo. Si habías escrito la velocidad a mano, VenB pregunta antes de sustituirla. Si la cambias después, dice cuánto llegarías antes o después del objetivo, y **Ajustar la velocidad al tiempo objetivo** la recalcula. La **llegada prevista** de Etapas se sustituye por el tiempo objetivo.
- **Planes anteriores:** un tiempo límite cambiado a mano pasa a ser el tiempo objetivo si era menor que el oficial; si era mayor, se quita y el plan lo avisa. La llegada prevista de Etapas pasa a ser el tiempo objetivo.
- **Textos de ayuda:** «Velocidad y paradas» explica que la velocidad es la media en movimiento de toda la ruta (varía en cada tramo con la pendiente y la fatiga) y para qué se usa según el horario elegido. En la Previsión, una nota explica cómo añadir puntos; **Añadir punto** es un botón normal y «Actualizar» pasa a **Actualizar los puntos**.

## 3.57

- **Informe semanal en tres partes:** primero el resumen de actividades, después las gráficas y, al final, las **notas del Diario** con fecha de esa semana (de lunes a domingo). En la página Informes, cada semana muestra lo mismo: el PDF, sus gráficas y sus notas. Para que un resumen escrito el lunes entre en el informe de la semana anterior, ponle la fecha del domingo. **Rehacer el informe de la última semana** recoge también las notas añadidas después.
- **Sin consejos aparte:** el consejo que salía de un fichero `notas.json` en la carpeta de un informe desaparece. Al abrir esta versión, cada `notas.json` pasa a ser una nota del Diario («Análisis de la semana» y «Pautas para la próxima semana») con la fecha del domingo de su semana, y el fichero se conserva como `notas.json.migrado`. Los ficheros de `VenB-datos/estado/` ya no se muestran en Informes.
- **PDF en otra pestaña:** el informe en PDF (en Inicio y en Informes), las gráficas de cada informe y la hoja de ruta de una prueba del calendario se abren en una pestaña nueva, como los documentos del Planificador.

## 3.56

- **Inicio, nuevo orden:** **Últimas actividades** sube una fila, justo después de «Forma y fatiga». En la última fila, la tarjeta de la izquierda reúne **Últimos informes semanales** (enlace al PDF del último informe y **Seguir leyendo informes**) y **Últimas notas** (la nota más reciente, recortada, con **Seguir leyendo…** y el formulario desplegable **Escribir una nota**). A la derecha siguen Próximos eventos y Anotar peso.

## 3.55

- **Informe semanal automático:** cada lunes, al abrir VenB, se prepara el informe de la semana anterior (de lunes a domingo) en un PDF de una página: horas, km y salidas de bici frente a la semana anterior y a la media de cuatro semanas; forma, fatiga y frescura (CTL, ATL y TSB); TSS; sueño, FC en reposo y VFC si el reloj los registra; y las gráficas de carga y de horas por semana. Si se está descargando de Garmin, espera a que termine para que entren las actividades del domingo. Solo se hace si ha habido actividades en las cuatro semanas anteriores. **Rehacer el informe de la última semana** lo prepara de nuevo tras añadir actividades.
- **Informes, una entrada por semana:** la sección **Revisiones** desaparece. Cada informe se despliega con su título («Semana del 16/11/2026 al 22/11/2026»), el enlace al PDF, sus gráficas y, si los hay, el consejo y las revisiones propias de esa semana.
- **Inicio, Últimas notas:** sustituye a «Último consejo». Muestra la nota más reciente del Diario, con un enlace para seguir leyendo, y permite escribir una nota sin salir de Inicio. En la página Informes, «Notas» pasa a llamarse **Notas del Diario**.
- **Gráficas, eje vertical con decimales:** cuando el paso entre marcas no es entero (por ejemplo, el peso en 3 meses o las horas de sueño), las marcas llevan los decimales necesarios. Antes salían valores repetidos, como 87, 87, 87, 88.

## 3.54

- **VenB Rutas, varios clubes u organizadores:** en **Ajustes > Perfiles de club u organizador**, el alta va en su propio bloque, **Añadir un club u organizador**, con un botón destacado que despliega el formulario. Tras guardar un perfil, VenB recuerda que se pueden tener todos los que se necesiten; mientras editas uno, un enlace lleva al alta de otro. Al generar, el Planificador propone en cada ruta nueva el último club usado.
- **Quitar el fondo de los logotipos:** al subir un logotipo, la casilla **Quitar el fondo de color liso** vuelve transparente el fondo de un solo color (blanco u otro): toma el color de las esquinas y borra solo la zona unida a los bordes, así que el interior del dibujo del mismo color se conserva, y suaviza el contorno sin dejar halo. En los logotipos ya guardados, el botón **Quitar el fondo** hace lo mismo. Se ven sobre un fondo a cuadros, y **Recuperar el original** deshace el cambio. Si el fondo no es liso o ya es transparente, VenB lo avisa y no cambia nada.
- **Mapa «Juego de Tronos», título legible:** el título de la ruta y la línea de distancia y desnivel llevan un halo blanco, como los demás rótulos de ese mapa, para distinguirse del relieve. Los mapas Al-Ballut y personal no cambian.
- **Informe semanal:** lee el sueño y la VFC con el formato de las bases de garmindb 4.

## 3.53

- **Histórico, lista de actividades con scroll:** en **Análisis > Histórico**, la sección **Actividades** va en una caja con unas 15 actividades a la vista y scroll para ver las demás. Los títulos de las columnas quedan fijos al bajar.
- **Kilómetros acumulados, seis temporadas:** en **Todo tu histórico**, además de la temporada actual (azul) y la anterior (naranja), las cuatro previas, en grises cada vez más claros cuanto más antiguas y con su propia entrada en la leyenda. Cada línea termina con su total y, delante, el año y un punto de su color (por ejemplo, «2023 11.049»). Si dos totales coinciden, se apilan en lugar de ocultarse.

## 3.52

- **Datos de Garmin protegidos ante las actualizaciones de garmindb:** el programa que descarga los datos de Garmin (garmindb) cambió en su versión 4 el formato de sus bases de datos, y la instalación de la 3.50 lo actualizó sin adaptarlas. Desde entonces las descargas se cortaban a medias: llegaban las actividades y el sueño, pero no la FC en reposo ni la VFC, y las actividades nuevas no entraban en la base (perfiles y validación de sensores). Inicio solo decía «Comprueba que el reloj se ha sincronizado». Ahora:
  - VenB instala siempre la misma versión de garmindb, probada con VenB, en lugar de la última que haya.
  - VenB anota con qué versión de garmindb se crearon las bases. Si cambia, o si una descarga avisa de que el formato no coincide, las rehace con los datos ya descargados en el ordenador, sin pedir nada a Garmin Connect: al instalar o, si no, antes de la siguiente descarga. Tarda entre 10 y 30 minutos, solo esa vez, y guarda una copia de las bases anteriores.
  - Si se queda sin datos de salud recientes porque la descarga falla, Inicio dice el motivo real.
  - VenB lee el sueño y la VFC en el formato nuevo de garmindb (bases propias) y en el antiguo, y la copia de seguridad los incluye.
  - Si al instalar la 3.52 hay que rehacer las bases, el instalador lo avisa y tarda un poco más.
- **Mapas e infografía en A4:** la hoja es siempre un A4, vertical, u horizontal si el track es más ancho que alto. En los mapas personal y «Juego de Tronos», el perfil va dentro del A4: el mapa deja sitio para que quepan el título y el cartucho sin tapar el track, y el cartucho se reduce en proporción. En la infografía, el mapa se encuadra para el alto que dejan la cabecera, el perfil y el pie.
- **Servicios más visibles:** en los mapas y en la infografía, cada servicio junto al track es un disco de color con su icono en blanco (agua en azul, bar en marrón, tienda en verde, gasolinera en morado), mayor que antes, con una línea fina hasta el sitio real si hay que apartarlo. La leyenda lleva los iconos en su color.
- **Brevets, resumen de la ruta:** botón 📈 en cada fila del historial, como en el Histórico: distancia, tiempo, perfil y recorrido de la actividad enlazada (o la que VenB deduce por fecha y distancia).

## 3.51

- **Infografía en un solo mapa:** VenB procura que todos los puntos quepan en un mapa, reduciendo las cajas (hasta dos tercios) o haciendo el mapa más alto, en lugar de repartirlos en varias hojas de 9 en 9. Si aun así no caben, hace dos: ida y vuelta, cortando en el punto más alejado de la salida, cada una encuadrada en su parte. Un BRM 1000 que antes salía en 4 hojas, con días mezclados, sale ahora en una.
- **Cajas en el orden de la ruta:** en una ruta circular, las cajas la rodean por el borde del mapa en el sentido en que se recorre (horario o antihorario), y las líneas que las unen a sus puntos ya no se cruzan. Las etiquetas del perfil se reducen con las cajas.
- **Descargas de OpenStreetMap más rápidas y robustas:**
  - Se pide todo lo de cada zona en una sola consulta: unas 8 veces menos peticiones.
  - En rutas extensas (más de 200 km de lado, como un BRM 1000) no se descargan aldeas, cascos urbanos ni servicios, que no se distinguirían a esa escala, y ríos, cumbres y embalses solo junto al track: en un BRM 1000, 20 consultas en lugar de más de 200.
  - Si el servidor falla en una parte, se conserva el resto y el plan avisa de **Mapas incompletos**; al volver a generar, solo se pide lo que falta. Una respuesta cortada por el servidor ya no se guarda.
- **Comprobar el servidor de mapas:** botón junto a **Generar** que hace una consulta mínima y dice si OpenStreetMap responde bien, va lento o está saturado, para decidir si generar ahora o más tarde.
- **Detener proceso:** botón para parar un análisis o una generación en marcha (también si se lanzó desde otra ventana de VenB). Lo descargado se conserva. Barra de avance con el tiempo que queda al descargar datos de OpenStreetMap, del IGN y teselas, y aviso de que con el servidor saturado puede pasar de una hora.
- **Ficheros generados** en dos columnas: la ruta con waypoints (GPX) a la izquierda; la tabla de tiempos y la página interactiva a la derecha.

## 3.50

- **Planificador, análisis con reloj:** mientras se analiza una ruta se ven el tiempo transcurrido, el paso en curso y, al consultar las altitudes del terreno, el lote y lo que queda (un BRM 1000 tarda unos 5 minutos; el servicio público de altitudes no admite más de una consulta por segundo).
- **Ruta para una web:** con la página interactiva generada, un ZIP para publicarla en tu web o en la de tu club: una carpeta con `index.html` (lo lleva todo dentro) y un LEEME con los pasos. **Como ficha de ruta**, con los tiempos desde la salida («+2:15») y sin fecha, cierres ni márgenes; o **con horario**. VenB muestra el código para insertarla en una página (en WordPress, bloque «HTML personalizado»); con la dirección de tu web en **Ajustes > Planificador**, sale ya completo. El manual explica cómo publicarla.
- **Mapas dibujados más fieles:** cada pueblo se dibuja sobre su casco urbano (zonas residenciales de OpenStreetMap), no en un hueco cualquiera junto al nombre, y un pueblo sin casco cerca no se dibuja; las aldeas y cortijadas junto a la ruta llevan unas casitas; los árboles sueltos van solo donde OpenStreetMap tiene bosque.
- **Servicios junto al track:** casilla **Marcar servicios junto al track** al generar. Los mapas Al-Ballut y personal y las infografías con mapa del IGN señalan fuentes 🚰, bares y restaurantes ☕, tiendas 🛒 y gasolineras ⛽ a menos de 400 m del track, como mucho uno de cada tipo cada pocos km; dentro de los pueblos, solo los supermercados de cadena. Con su leyenda al pie.
- Corregido: si VenB se cerraba y se volvía a abrir durante una generación larga (o había otra VenB abierta sobre los mismos datos), la página decía «El proceso se interrumpió» aunque seguía trabajando, y al pulsar Generar respondía «Este plan ya se está procesando» sin mostrar nada. Ahora el proceso deja una señal de vida cada pocos segundos: mientras siga trabajando, la página lo sabe y muestra el reloj y el paso en curso.
- Incluye también lo de la [3.47](https://github.com/jj99211/VenB/releases/tag/v3.47): explicación y botón para la velocidad calculada desde la llegada prevista de las etapas, y el calendario que se cerraba al cambiar de mes.

## 3.47

- **Planificador, etapas:** con una llegada prevista, la velocidad media en movimiento se calcula para llegar a esa hora y no se puede editar. Ahora la página lo explica junto a «Llegada prevista» y junto al campo de velocidad, que se ve atenuado, y el botón **Quitar la llegada prevista y escribir la velocidad** lo deja editable de nuevo.
- Corregido: en el calendario de fecha y hora, las flechas de mes cerraban el calendario sin dejar elegir el día.

## 3.46

- **Planificador:** en una ruta sin hoja, el último punto se llama por defecto «Llegada» en lugar de «Meta» (también en el GPX con waypoints). Se puede cambiar en la tabla de Previsión.
- Tipos de punto nuevos **🏘️ Población** y **🏞️ Panorámica** (también en las infografías y la página interactiva), además de ⭐ Punto de interés.
- **Perfil más fiel:** el modelo del terreno a veces dibuja dientes de sierra en un puerto continuo (puentes sobre barrancos, desmontes, laderas junto a la carretera), y se notaban en el perfil, en la infografía, en los tiempos y en el GPX descargable. Ahora se quitan las contrapendientes pequeñas y, si el modelo sale claramente dentado y el GPX trae un perfil limpio con un desnivel parecido, se usan las altitudes del GPX. El registro del análisis indica de dónde salen.

## 3.45

- **Infografías:** la leyenda de los tipos de punto y la de la pendiente del track ya no se pueden solapar. Cada una comparte línea solo si cabe entera; si no, baja a una fila propia (y la de tipos se parte en varias si hiciera falta) y el pie crece.
- Incluye todas las novedades de las versiones anteriores, también las de la [3.43](https://github.com/jj99211/VenB/releases/tag/v3.43) (Super Brevet, tiempo límite personal, etapas, puntos en el mapa, nombres de Garmin Connect) y la [3.44](https://github.com/jj99211/VenB/releases/tag/v3.44) (reloj al generar, tiempo en horas y minutos, descanso por noche, tipo Puerto): basta con instalar esta.

## 3.44

- **Planificador, generar:** mientras se generan los documentos, un reloj muestra el tiempo transcurrido y el paso en curso; el registro completo queda plegado en «Ver el detalle del proceso».
- **Tiempo límite o deseado** en horas y minutos: listas desplegables en las que también se puede escribir.
- **Etapas:** cada noche puede tener su propio descanso; el descanso diario es el de partida.
- Tipo de punto nuevo **⛰️ Puerto**, también en las infografías y la página interactiva.
- La explicación de la tabla de Previsión va, más breve, junto a los botones «Añadir punto» y «Actualizar».
- Corregido: en un recorrido libre ya no aparece el campo «Distancia» vacío.

## 3.43

- **Planificador, tipo de ruta y distancia:** la distancia se elige según el tipo: en un brevet, solo las estándar (200 a 1.000 km); en una Super Randonnée, 600 km; en el tipo nuevo **Super Brevet**, de 1.200 a 2.000 km, con los tiempos del reglamento de Randonneurs Mondiaux. En un recorrido libre no se elige distancia.
- **Tiempo límite editable:** se rellena con el oficial, pero se puede cambiar (por ejemplo, una SR cicloturista). Entonces los cálculos son personales y no siguen la tabla oficial, y la página lo explica. Con un tiempo personal o en un recorrido libre, aviso si la media neta queda por debajo de 12 km/h o por encima de 28 km/h.
- **Etapas:** en los brevets de 400 km o más, las SR, los Super Brevets y los recorridos libres, la ruta se puede organizar en varios días (hasta 7): paradas para dormir, descanso diario y llegada prevista, de la que sale la velocidad necesaria.
- **Puntos en el mapa:** con 📍 se elige el punto exacto en un mapa, sobre el track, y VenB propone el nombre de la localidad.
- **Garmin Connect:** los nombres cambiados en Connect llegan a VenB tras cada descarga.

## 3.42

- **Temporadas:** todas las cuentas anuales (km, horas, salidas y desnivel por año, acumulados y mapa por mes del Histórico, kilómetros de brevet y bicis) van por la temporada de Ajustes, que lleva el año en que se disputa: con inicio en noviembre, la temporada 2027 empezó el 01/11/2026. Al cambiar el mes se recalcula todo el historial.
- El inicio de temporada se elige entre septiembre y abril (por defecto, noviembre); el mapa por mes empieza por ese mes y el filtro «Temporada» de Brevets lo sigue. Corregida la temporada de las bicis con inicio en primavera.

## 3.41

- **Brevets:** el historial va en una caja con scroll (unas 15 filas a la vista) con la cabecera fija; los botones **Editar** y **Borrar** son más grandes y claros.
- Las pruebas registradas por etapas («PBP2019_Etapa01», «…_SinGPS» para los km no grabados) cuentan como una sola prueba en el resumen, en los kilómetros por tramo y en el R5000/R10000; los km siguen siendo los reales, sin duplicar.
- **Registrar un brevet** empieza plegado y avisa de que lo registrado a mano no se enlaza con Garmin: las pruebas grabadas (también las SB) se promueven desde el Histórico, una vez por etapa, para no duplicar km.
- El filtro «Actividad» ya no cuenta como enlazadas las filas de km sin grabar.
- **Mejor tiempo por tipo de prueba:** una fila por cada distancia de BRM, las SR, cada superbrevet (PBP, LEL, MGM…) y las Flechas. Las pruebas por etapas compiten con su tiempo total, de la primera salida a la última llegada; las incompletas o con km sin grabar cuentan, pero no compiten.
- Guías rápidas de instalación de una página.

## 3.40

- **Actualización con un clic.** Las versiones se publican en GitHub. VenB avisa en Inicio (VenB Rutas, en el Planificador) y, con **Actualizar ahora**, descarga la versión nueva, comprueba el fichero, se cierra, se instala junto a tus datos y se vuelve a abrir. En **Ayuda > Acerca de** se ve la última comprobación y se puede buscar en el momento. Desde la 3.39 o anteriores hay que instalar esta versión a mano una vez.
- **VenB Rutas usa su propio puerto (8878)**: puede estar abierta a la vez que VenB (8877).
- **Planificador:** el GPX con waypoints está siempre entre los ficheros, también antes de generar, y se rehace al cambiar los puntos. Los ficheros generados se ordenan con las infografías y los mapas arriba y la ruta GPX, la tabla de tiempos y la página interactiva debajo.
- **Brevets:** el historial cabe a lo ancho, una prueba por línea y con la cabecera fija, y se puede filtrar por nombre, año, temporada, tipo, distancia, club, inscripción, homologación, R5000, R10000, actividad enlazada, tiempo frente al límite, fechas y pruebas válidas para la PBP 2027, con el recuento y los km de lo que queda a la vista.
- Guías de instalación y actualización en PDF para cada edición.
- La edición de Randonneurs Andalucía deja de publicarse: VenB Rutas, con el perfil del club, la sustituye y usa los mismos datos.
