# Resume: de editor a producto gestionado por ChatGPT

Fecha: 27 de noviembre de 2026. Estado: propuesta de producto para decidir e implementar.

## 1. Decisión de producto

**ChatGPT gestiona tu búsqueda laboral. Resume te permite ver, entender y descargar el resultado.**

La interfaz será de consulta interactiva: explorar, buscar, filtrar, abrir detalles, revisar versiones y descargar. Crear o cambiar información profesional, CVs y postulaciones se hace conversando con ChatGPT.

El motor de composición, las plantillas y la exportación siguen siendo capacidades centrales del producto. El usuario deja de operar sus piezas manualmente.

Supuesto de esta propuesta: ChatGPT es el producto externo conectado por MCP. El repositorio ya tiene esa integración; no tiene un chat propio que converse con el modelo. La experiencia y el onboarding se diseñan primero para ChatGPT, conservando la compatibilidad existente con otros clientes.

### Público y necesidad principal

Hipótesis inicial: profesionales en búsqueda activa que usan ChatGPT, adaptan su CV para distintas oportunidades y necesitan recordar qué presentaron y qué sigue en cada proceso. La base actual de experiencias y revisión está especialmente orientada a perfiles tecnológicos; conviene validar primero con ese segmento.

Tres trabajos que el producto debe resolver:

1. «Quiero presentar mi experiencia de forma relevante para este puesto».
2. «Quiero saber en qué quedó cada proceso y qué tengo próximo».
3. «Quiero entender y confiar en lo que preparó mi asistente».

La propuesta de valor es la continuidad entre trayectoria, CV preparado, versión enviada e historial de la oportunidad.

## 2. Diagnóstico de la versión actual

Análisis basado en código, documentación y capturas del repositorio. Las capturas son referencias históricas; no se realizó una sesión de uso del despliegue ni una prueba real de conexión con una cuenta ChatGPT durante este análisis. Las observaciones de usabilidad son hipótesis a validar con usuarios.

| Área | Evidencia actual | Decisión recomendada |
| --- | --- | --- |
| Navegación | `Sidebar.tsx` expone seis destinos, principalmente mediante iconos: Postulaciones, Proyectos, Comparación, Personal, Experiencia y Biblioteca. | Tres destinos con texto visible: Postulaciones, CVs y Mi trayectoria. |
| CVs | `Home.tsx` mezcla listado de «Proyectos», wizard de creación y formularios de perfil. | Separar lectura de CVs y lectura de trayectoria; usar vocabulario del usuario. |
| Editor | `App.tsx` combina grafo, tabla, propiedades, catálogo, metadatos, paneles móviles y generación manual. | Sustituir el workspace por un lector de CVs. |
| Trayectoria | Trabajos, logros, niveles y secciones están repartidos entre `Home.tsx`, `Master.tsx` y `Templates.tsx`. | Unificar la consulta por empresa/puesto, logros, educación y otras secciones. |
| Postulaciones | Lista/tablero, filtros, historial, próximos eventos, duplicados y CV adjunto ya existen; también abundante edición manual. | Aprovechar las capacidades de consulta y retirar controles de escritura. |
| Gestión conversacional | `src/mcp/tools.ts` cubre perfil, secciones, entradas, logros, CVs y postulaciones. | Convertirla en el flujo principal y cerrar brechas de tareas cotidianas. |
| Conexión | El onboarding entrega una URL MCP y pasos de configuración; los prompts se copian al portapapeles. | Diseñar conexión guiada y comprobar una operación real antes de darla por lista. |
| Comparación | `CvComparison.tsx` usa `demo.ts` y mantiene cambios solo en estado local. | Sacar la demo de la navegación del producto; rescatar su interacción para una comparación real posterior. |
| Compatibilidad | `mockMatchScore()` en `Home.tsx` calcula porcentajes a partir del identificador del CV. | Eliminar estos porcentajes de la experiencia real. |
| Revisión real | `cvReview.ts` ya detecta aspectos de redacción, longitud estimada y coincidencias de términos. | Mostrar hallazgos concretos, con sus límites; no presentarlos como probabilidad de contratación o aprobación ATS. |
| Generación | `cvBuilder.ts` y `documentOps.ts` son compartidos por UI y MCP; el grafo del dominio no depende de React Flow. | Retirar el editor visual conservando inicialmente el motor y la compatibilidad de datos. |
| Versiones | `CvVersion` guarda fecha y snapshot de contenido; el lector aplica estilo y secciones actuales del CV. | Versionar también la presentación para que las nuevas versiones sean reproducibles. |
| Estado inicial | `defaultApplicationStatuses()` empieza en «CV enviado»; `createApplication()` usa el primer estado activo. | Añadir preparación y separar creación del envío real. |
| Fecha de envío | Algunas vistas y respuestas sustituyen una fecha de postulación desconocida por la fecha de creación. | Mostrar «Fecha de envío sin registrar» y distinguirla de «Creada el». |
| Exportación | `download.ts` abre impresión para PDF y genera HTML con extensión `.doc`. | Describir correctamente la exportación actual y validar su calidad; evaluar descarga PDF directa como mejora posterior. |
| Actualizaciones en vivo | Supabase Realtime y merge de datos ya existen; la UI muestra estado de guardado local. | Mostrar estado de conexión/sincronización y cambios recibidos. |
| Enlaces al resultado | `build_cv` devuelve la URL general de la app. La navegación principal vive en estado React. | Devolver enlaces estables al CV, versión y postulación específicos. |

### Lectura de producto

La promesa del README y de la landing ya es conversacional. La aplicación, en cambio, sigue requiriendo entender conceptos de una herramienta de autoría. Hay dos maneras completas de operar el mismo contenido y poca jerarquía entre ambas.

La simplificación debe reducir decisiones y conceptos, además de botones. Ocultar el editor dentro de menús no resuelve esa contradicción.

## 3. Contrato de interacción

| En Resume | En ChatGPT |
| --- | --- |
| Buscar, filtrar y ordenar. | Cargar o corregir información profesional. |
| Abrir oportunidades, CVs, logros y enlaces. | Crear, adaptar, renombrar o eliminar un CV. |
| Elegir qué versión consultar. | Generar nuevas versiones y cambiar su estilo. |
| Revisar diferencias entre versiones, cuando estén disponibles. | Registrar envíos y asociar la versión efectivamente enviada. |
| Explorar requisitos y evidencia, cuando exista análisis real. | Registrar notas, entrevistas y cambios de estado. |
| Descargar o imprimir la versión consultada. | Gestionar secciones y estados personalizados. |
| Copiar un pedido contextual para continuar en ChatGPT. | Aplicar las correcciones solicitadas. |
| Gestionar sesión y conexión del asistente. | Revertir cambios de contenido mediante operaciones soportadas. |

Las preferencias de lectura —zoom, filtros, pestaña, vista seleccionada— son estado local o de navegación. No crean versiones ni escriben el documento profesional. La configuración de cuenta y conexión sigue siendo operable desde la web.

Regla de diseño: una acción principal por contexto, controles de navegación evidentes y detalles secundarios bajo demanda. Ninguna acción depende exclusivamente de hover; debe funcionar con teclado y pantalla táctil.

## 4. Arquitectura de información objetivo

```text
Resume        Postulaciones     CVs     Mi trayectoria
                                            ChatGPT conectado · Cuenta

Postulaciones
  Próximos eventos / pendientes de seguimiento
  Búsqueda y filtros breves
  Lista de oportunidades → detalle → CV preparado/enviado

CVs
  Listado → documento → versiones
                       → revisión / aviso

Mi trayectoria
  Perfil → empresas y puestos → logros
         → educación, proyectos y otras secciones
```

La pantalla inicial será Postulaciones, con el resumen relevante integrado. Así evitamos añadir otro dashboard como destino separado.

### A. Postulaciones: entender qué sigue

- Priorizar próximos eventos y procesos sin novedades, usando los datos existentes.
- Lista por defecto: empresa, puesto, estado, próximo evento/último movimiento y CV asociado.
- Búsqueda visible; filtros rápidos para En preparación, En curso y Cerradas. Los estados específicos y el orden viven en filtros secundarios.
- Abrir una fila muestra un detalle con resumen, aviso, CV, próximos eventos y línea de tiempo.
- Los estados se muestran como etiquetas, sin selectores de edición.
- Acción contextual: «Continuar en ChatGPT», con una petición que identifica inequívocamente esa oportunidad.
- El tablero puede conservarse como vista secundaria si la validación demuestra valor; las tarjetas abren detalles y no cambian estados al arrastrarlas.
- En móvil, el detalle ocupa la pantalla y volver recupera filtros y posición de la lista.

### B. CVs: el documento es protagonista

- Renombrar «Proyectos» a «CVs».
- Cada elemento muestra puesto/empresa, versión más reciente, fecha y relación con una oportunidad, cuando existe.
- El lector abre el documento con un encabezado breve: identidad, versión y descarga.
- Índice de secciones, zoom y ajuste al ancho como controles de lectura.
- Historial de versiones accesible desde un único selector; versión enviada claramente identificada.
- Ante una nueva versión remota: aviso «Hay una nueva versión». Mantener la lectura actual hasta que el usuario abra la nueva.
- Revisión contextual con hallazgos verificables y aviso original; las mejoras se piden en ChatGPT.
- A futuro, seleccionar un requisito resalta los fragmentos que lo respaldan; seleccionar un logro permite consultar su procedencia.

Esquema del lector:

```text
← CVs       Backend Engineer · Acme       v3 ▾       Descargar
─────────────────────────────────────────────────────────────
                 Documento                Detalle contextual
                                          Aviso / Revisión
                                          Fuente del logro
                                          Continuar en ChatGPT
```

El panel contextual aparece cuando aporta información; en móvil pasa a una vista secundaria. No hay paneles acoplables ni un espacio de trabajo configurable.

### C. Mi trayectoria: reconocer la información propia

- Una vista de perfil legible, con experiencia agrupada por empresa y puesto.
- Expandir un puesto descubre sus logros y habilidades asociadas.
- Buscar una habilidad filtra la evidencia disponible, no solo una lista de etiquetas.
- Educación, proyectos, idiomas y otras secciones se integran con el mismo patrón.
- Distinguir información propia de ejemplos o experiencias de catálogo presentes en datos heredados.
- Vacíos concretos: «Este puesto todavía no tiene logros registrados», con un pedido contextual a ChatGPT.
- La consulta no obliga a conocer «master», «banco», «nodo», «entrada» o «grafo».

## 5. Flujos principales

### Primera sesión

1. Crear cuenta e iniciar sesión.
2. Mostrar la promesa en una frase y guiar la conexión de ChatGPT.
3. Verificar lectura de la cuenta mediante una llamada MCP real. Una autorización existente no prueba que el flujo esté funcionando.
4. Ofrecer un pedido inicial: «Cargá mi trayectoria en Resume a partir de este CV y preguntame los datos que falten».
5. La web recibe los datos y muestra el resultado organizado.
6. Señalar el siguiente resultado posible: preparar el primer CV para un aviso.

El hito de activación es un primer CV útil abierto en Resume, con acceso a su exportación. Completar OAuth por sí solo no equivale a activación.

### Preparar una oportunidad

1. En ChatGPT: «Prepará mi CV para este aviso» y enlace o texto.
2. El asistente obtiene el texto; si no puede leer el enlace, solicita que se pegue el contenido.
3. Consulta duplicados, utiliza experiencia registrada y crea una oportunidad en preparación.
4. Genera una versión del CV y revisa los hallazgos del motor.
5. Devuelve un enlace directo a esa versión.
6. En Resume, el usuario revisa el documento y lo descarga o pide un ajuste contextual en ChatGPT.
7. Solo cuando el usuario comunica que lo envió se registra el envío, su fecha y la versión correspondiente.

### Registrar una novedad

1. En ChatGPT: «Me llamaron de Acme; tengo entrevista el martes a las 10».
2. Identifica el proceso correcto y aclara fecha/zona horaria si son ambiguas.
3. Registra el evento y el estado correspondiente.
4. Resume refleja el cambio y permite abrir su contexto.

### Corregir un CV

1. El usuario detecta un problema en una versión.
2. Copia un pedido contextual que contiene CV y versión; agrega la corrección en ChatGPT.
3. El asistente determina si corrige la trayectoria fuente o solo la redacción de ese CV y genera una nueva versión.
4. Resume conserva la versión anterior y permite consultar la nueva.

## 6. El puente entre Resume y ChatGPT

Este es el principal riesgo de experiencia: retirar la edición web aumenta la dependencia del cambio de contexto entre dos productos.

### MVP viable

- Un acceso persistente a conexión/ayuda de ChatGPT.
- Una acción contextual por detalle, que prepara un mensaje con intención, identificadores y versión.
- Ejemplo: «Quiero ajustar el CV Backend — Acme, cv_id=…, version_id=…. Revisalo antes de cambiarlo; quiero…».
- Separar «Copiar pedido» de «Abrir ChatGPT» cuando la integración no garantice transportar el mensaje.
- Un mensaje copiado no se presenta como enviado ni ejecutado.
- Las herramientas MCP devuelven enlaces privados y estables al resultado; tras iniciar sesión se conserva el destino.

Antes de cerrar el diseño de onboarding, verificar en cuentas del segmento objetivo la disponibilidad actual del conector, requisitos de plan/configuración y recorrido en escritorio/móvil. El texto del código no acredita por sí solo soporte en todos esos entornos.

Un chat embebido con API propia implicaría otra decisión de producto: conversación, costes y contexto gestionados por la app. Queda fuera de esta primera simplificación.

## 7. Confianza y consistencia: requisitos de la primera versión

### Preparado no significa enviado

- Estado inicial explícito «En preparación».
- Distinguir CV asociado para preparar de CV efectivamente enviado.
- Registrar envío con fecha y versión específica; evitar referencias a «latest» para envíos históricos.
- Generar o descargar un CV no produce un evento de envío.
- Una nueva adaptación no reemplaza silenciosamente la referencia del envío anterior.
- Revisar datos heredados sin inferir retrospectivamente que una preparación fue un envío real.

### Las versiones deben poder reproducirse

- Guardar contenido, plantilla, tipografía, márgenes, formato de página, secciones activas y etiquetas necesarias por versión.
- El lector y la exportación resuelven la misma versión completa.
- Las versiones anteriores al cambio pueden tener solo contenido histórico; indicarlo, porque el estilo original no se puede recuperar con certeza si no se guardó.
- Para fidelidad exacta a largo plazo, evaluar conservar el archivo exportado o versionar también el renderizador. Congelar opciones de estilo es el primer paso, no una garantía de identidad binaria del PDF.
- Evitar que eliminar un CV invalide el historial de una postulación enviada; definir archivo o conservación de la versión referenciada.

### Evidencia real

- Eliminar porcentajes simulados y comparación de demo del flujo normal.
- Mostrar revisión heurística como tal: coincidencias de términos, observaciones y longitud estimada.
- Para comparación semántica futura, almacenar requisitos, referencias a evidencia, explicación, versión analizada y fecha.
- Los enlaces entre fuente y CV necesitan identificadores de procedencia estables: hoy los bullets del builder reciben nuevos IDs y no conservan explícitamente el ID del logro fuente.
- Separar hechos profesionales y redacción adaptada por CV para que una corrección de estilo no altere involuntariamente toda la trayectoria.

### Actualizaciones comprensibles

- Estado de conexión y última sincronización observable, con recuperación ante fallos.
- Resaltar brevemente qué dato cambió sin desplazar el foco ni cambiar de pantalla.
- No mostrar progreso de generación inferido: «Generando» requiere un estado real de operación; con los datos actuales se puede afirmar que llegó una nueva versión.
- Para historial de cambios fuera de postulaciones hace falta instrumentación adicional: actor, operación, entidades afectadas, resultado y fecha.
- Las operaciones compuestas deben comunicar éxito completo o fallo recuperable; revisar escritura entre tablas y reintentos para no dejar resultados parciales o duplicados.

## 8. Plan de entrega

Fases por resultado, no una estimación de calendario. El esfuerzo debe estimarse después del prototipo y de probar el recorrido real con ChatGPT.

### Fase 0 — Validar el recorrido central

**Objetivo:** demostrar que se puede gestionar el producto desde ChatGPT y recuperar el resultado con facilidad.

- Prototipo navegable de las tres secciones y el lector de CV.
- Prueba con cinco personas del segmento: conectar, cargar trayectoria, preparar CV, encontrarlo y comunicar una novedad.
- Auditar cobertura MCP de tareas que dejarán de tener formulario, incluyendo editar/eliminar eventos, gestionar estados y corregir redacción por CV. Priorizar herramientas orientadas a tareas sobre obligar al asistente a modificar JSON genérico.
- Probar enlaces directos y conservar destino a través del login.
- Confirmar requisitos reales de conexión en las cuentas elegidas.

**Salida:** flujo entendido y conexión viable; inventario de brechas con solución definida antes de retirar los controles equivalentes.

### Fase 1 — MVP de consulta interactiva (P0)

**Objetivo:** completar los tres trabajos principales con información real y sin edición profesional en la web.

1. Navegación Postulaciones / CVs / Mi trayectoria, con rutas estables.
2. Lector de CV, selector de versión y exportación consistente.
3. Postulaciones de consulta con búsqueda, filtros, detalle, próximos eventos e historial.
4. Trayectoria unificada y desplegable.
5. Conexión guiada y pedidos contextuales a ChatGPT.
6. Sincronización observable y recuperación ante errores.
7. Corrección de preparado/enviado, fecha desconocida y referencias a versiones enviadas.
8. Presentación congelada para nuevas versiones y tratamiento explícito de versiones heredadas.
9. Retirada de wizard, formularios CRUD, tests de experiencia, edición de estados, editor de nodos, paneles acoplables y controles de estilo.
10. Retirada de porcentajes simulados y acceso productivo a la comparación demo.

**Criterios de aceptación:**

- Desde una cuenta nueva se puede cargar trayectoria, preparar un CV y registrar una novedad mediante ChatGPT.
- Los enlaces del asistente abren la entidad y versión correctas, también después del login o de recargar la página.
- Navegar, seleccionar un CV o filtrar no escribe el documento profesional ni crea versiones.
- Un cambio remoto se refleja sin recargar; un fallo de conexión tiene estado visible y recuperación.
- Consultar una versión antigua no cambia la versión asociada al envío.
- Crear, regenerar o descargar no marca una oportunidad como enviada.
- Los datos existentes se pueden consultar y las versiones heredadas tienen tratamiento explícito.
- Los flujos de consulta y exportación se validan en móvil, escritorio y con teclado.

### Fase 2 — Interacción que aporta comprensión (P1)

- Comparación real aviso ↔ CV, con evidencia navegable.
- Diferencias legibles entre dos versiones: contenido añadido, retirado o reformulado.
- Procedencia de logros y habilidades usados en el documento.
- Actividad reciente con enlaces al resultado y resumen de cambios del asistente.
- Mejorar exportación: decidir si impresión a PDF satisface el uso real o hace falta archivo PDF descargable directamente.
- Evaluar tablero de consulta según uso, manteniéndolo secundario.

**Salida:** el usuario entiende qué cambió y por qué su CV respalda los requisitos, sin necesitar inspeccionar estructuras internas.

### Fase 3 — Simplificación interna (P2)

- Sustituir progresivamente grafo como modelo de composición por selección explícita de secciones, entradas y logros.
- Conservar compatibilidad de versiones históricas y migrar documentos sin pérdidas.
- Retirar dependencias, estilos y código del editor visual que ya no tengan consumidores.
- Optimizar las lecturas y sincronización según volumen y mediciones reales.

El retiro del canvas no exige esta migración completa: el dominio ya puede ejecutarse sin React Flow. La nueva UI puede aprovecharlo desde la fase 1.

## 9. Mapa técnico para ejecutar el plan

| Zona | Trabajo principal |
| --- | --- |
| `src/ui/App.tsx` | Reemplazar coordinación del editor por navegación y composición de vistas de lectura. |
| `src/ui/components/Sidebar.tsx` | Tres destinos, etiquetas visibles y acceso claro a conexión/cuenta. |
| `Home.tsx`, `Master.tsx`, `Templates.tsx` | Extraer consultas de CVs y trayectoria; retirar flujos de edición correspondientes. |
| `GraphCanvas.tsx`, `RoleGraphs.tsx`, `SourceTable.tsx`, `src/ui/flow.ts` | Retirar del recorrido productivo y revisar consumidores antes de limpiar código/dependencias. |
| `applications/` | Conservar filtros, búsqueda y cronología; sustituir formularios, selectores de estado y drag-and-drop de escritura. |
| `ResumePreview.tsx`, `download.ts` | Renderizar/exportar la versión completa seleccionada. |
| `comparison/` | Aprovechar patrones visuales cuando haya datos reales; sacar la demo del recorrido principal. |
| `assistant/` | Onboarding verificable y mensajes con contexto específico. |
| `useDocumentSync.ts`, `ports/documentStore.ts`, adaptador Supabase | Separar observación del documento de escritura automática; exponer salud de sincronización. |
| `src/mcp/tools.ts`, `guide.ts` | Enlaces al resultado, semántica de preparación/envío y operaciones faltantes para gestionar todo por conversación. |
| `domain/model.ts`, `documentOps.ts`, `cvBuilder.ts`, `parse.ts`, adaptadores y migraciones | Evolución de versiones, procedencia y compatibilidad. |
| `Root.tsx`, `openDocument.ts`, backend local | Conservar inicialización/importación de cuenta como casos explícitos; definir modo local como demo/desarrollo al retirar la edición web. |

La UI actual llama `openCvGraph()` y modifica el documento para abrir un CV. En el lector nuevo, `cvId` y `versionId` pertenecen a la ruta/estado de consulta. Del mismo modo, la suscripción remota no debe desembocar en un autoguardado de la UI.

La condición read-only describe la interacción profesional del frontend. Las herramientas MCP siguen necesitando escritura autorizada; no se debe quitar indiscriminadamente ese permiso al usuario en la base de datos.

Verificación al implementar: build, lint y pruebas existentes de dominio/MCP; añadir pruebas significativas de versiones congeladas, envíos y lectura sin escrituras, y recorridos de integración de sincronización y enlaces. Validación visual y de exportación aparte.

## 10. Métricas y validación

No hay una línea base de uso establecida en este análisis. Instrumentar primero y comparar el rediseño con la versión actual.

**Métrica principal:** usuarios que completan el ciclo «preparar un CV para una oportunidad → abrir la versión correcta → iniciar su exportación».

Métricas de apoyo:

- Conversión por paso: cuenta → conexión comprobada → trayectoria cargada → primer CV abierto → exportación iniciada.
- Tiempo hasta el primer CV útil.
- Porcentaje de tareas conversacionales completadas sin ayuda manual o técnica.
- Tiempo para localizar el próximo evento y la versión enviada a una empresa.
- Latencia entre escritura confirmada y cambio visible; errores de sincronización y operaciones incompletas.
- Frecuencia de retorno para consultar procesos y registrar novedades.
- Fricción del puente: pedido copiado, salida a ChatGPT y resultado posterior, sin asumir causalidad si no existe correlación de operación.

Objetivos iniciales de validación, sujetos a ajuste:

- Al menos 4 de 5 participantes encuentran el CV solicitado y el próximo evento sin orientación.
- Al menos 4 de 5 distinguen preparación, descarga y envío real.
- Cada participante puede explicar qué hace en ChatGPT y qué hace en Resume.
- Ninguna tarea central requiere aprender conceptos del editor de grafos.

Con la exportación actual se puede medir apertura del diálogo de impresión, no confirmar que el usuario guardó un PDF. El evento analítico debe reflejar esa diferencia.

## 11. Decisiones que deben cerrarse antes de implementar

1. Confirmar ChatGPT externo como canal principal, tal como asume esta propuesta.
2. Validar la disponibilidad del conector para el público inicial y su coste de onboarding.
3. Definir cuándo se registra un envío y cómo se conserva su versión si luego se archiva/elimina un CV.
4. Acordar si impresión a PDF alcanza para el MVP y qué promesa se hace sobre fidelidad de versiones históricas.
5. Elegir una cohorte pequeña de usuarios actuales para validar migración y consulta de datos existentes.

**Recomendación final:** lanzar primero una experiencia coherente de tres secciones, centrada en documentos y procesos reales. La interactividad distintiva viene después de poder recorrer de forma confiable el circuito ChatGPT → resultado visible → revisión → descarga → seguimiento.
