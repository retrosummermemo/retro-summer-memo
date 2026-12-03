/** The everyday requests: what the user types to their assistant to drive Retro Summer Memo. */
export const prompts = {
  verifyConnection: 'Verificá mi conexión con Retro Summer Memo usando verify_connection y decime a qué perfil estás conectado.',
  start: 'Preparemos mi Retro Summer Memo: fijate qué me falta y preguntame',
  updateInfo: 'Actualizá mi info en Retro Summer Memo',
  analyze: 'Mirá este aviso: <link>',
  apply: (company: string) => `Me quiero postular a ${company || '<empresa>'}: armemos el CV`,
  buildCv: 'Armemos el CV para <link del aviso>',
  personalSite: 'Ayudame a armar mi página personal minimalista en Retro Summer Memo (sección Mi sitio). Usá lo que sabés de mí en nuestras conversaciones y consultá mi perfil con get_personal_site. Proponeme un titular corto, bio humana, notas para "Sobre mí", proyectos y links, y cuando te confirme guardalo con update_personal_site.',
  onboardPersonal: 'Quiero crear mi CV maestro en Retro Summer Memo. Consultá mi perfil y ayudame a completar nombre, email, teléfono, ubicación y enlaces profesionales que quiera incluir. Preguntame por lo que falte, sin volver a pedir lo que ya tenés. Guardá mis respuestas con update_profile. Al terminar este paso, guardá extra.onboardingPersonalCompleted=true con update_profile, conservando los demás datos. No marques el paso como completo antes de guardar la información.',
  onboardHistory: 'Sigamos con mi CV maestro en Retro Summer Memo. Voy a pegar el texto de mi perfil de LinkedIn o adjuntar un CV viejo tal como está; no me pidas que lo actualice. Si todavía no compartí el material, pedímelo. Consultá mi trayectoria registrada y organizá el material en empleos, puestos, fechas, estudios, proyectos y certificaciones, sin duplicar entradas ni inventar datos. Preguntame por ambigüedades. Creá las entradas correspondientes y proponé los logros extraídos con propose_experience, vinculados a su puesto o proyecto, para que pueda revisarlos. Si no tengo experiencia laboral, organizá mis estudios y proyectos. Al terminar de guardar la trayectoria, guardá extra.onboardingHistoryCompleted=true con update_profile y compartime el enlace para revisar los logros.',
  onboardLearning: 'Completemos mi CV maestro en Retro Summer Memo con lo que aprendí en los últimos años. Mi CV viejo puede estar desactualizado: no me pidas reescribirlo. Revisá mi trayectoria y el material que compartí en esta conversación; ayudame a identificar qué aprendí desde entonces. Haceme preguntas cortas, de a una, sobre nuevos trabajos, responsabilidades, herramientas, proyectos, cursos y resultados. Usá solo información que te compartí o confirme; no supongas que conocés otras conversaciones ni inventes habilidades, fechas o métricas. Ordená mis respuestas e incorporalas en el empleo, proyecto, estudio o sección que corresponda, evitando duplicados. Proponé los nuevos logros con propose_experience y compartime el enlace para revisarlos. Cuando confirme que terminamos y hayas guardado la información, guardá extra.onboardingLearningCompleted=true con update_profile. Devolveme un resumen de mi master y su enlace. Después podremos preparar un CV específico a partir de un aviso laboral.',
  news: (company: string, next?: string) =>
    `Me confirmaron de ${company || '<empresa>'}, ${next ? `pasé a ${next}` : 'pasé a la siguiente etapa'}, es el <fecha>`,
  debrief: (company: string, stage: string) =>
    `Te cuento cómo me fue en ${stage || 'la entrevista'} con ${company || '<empresa>'}: me preguntaron…`,
  research: (company: string) => `Investigá ${company || '<empresa>'} y guardá lo importante en Resume`,
  prepare: (company: string) => `Preparame para la próxima etapa con ${company || '<empresa>'}`,
}

/** For the instructions of a project in Claude or ChatGPT: every chat starts by looking at Resume. */
export const projectInstructions =
  'Usá Resume (el conector) para todo lo de mi búsqueda laboral y mi carrera. Resume es la fuente de verdad de mis postulaciones, mi carrera, mis CVs y mis procesos: si te pregunto por mis postulaciones, cuántas tengo, en qué etapa está cada una, mi tasa de rechazo o mi historial, consultá Resume antes de responder, nunca de memoria. Al empezar cada chat sobre trabajo, llamá a get_started y seguí lo que sugiere. Si te paso el link de un aviso, guardalo como "Analizando propuesta" y decime cómo encaja conmigo. Si te cuento novedades de un proceso, actualizalo sin que te lo pida.'
