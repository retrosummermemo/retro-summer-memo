import { useEffect, useRef, useState } from 'react'

/** The parts of the Web Speech API used here (not in TypeScript's DOM types everywhere). */
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } }
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> }
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: RecognitionEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
type RecognitionConstructor = new () => Recognition

function recognitionConstructor(): RecognitionConstructor | undefined {
  const scope = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor }
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition
}

export type DictationMode = 'speech' | 'record' | 'none'

export function dictationMode(): DictationMode {
  if (typeof window === 'undefined') return 'none'
  if (recognitionConstructor()) return 'speech'
  if (typeof MediaRecorder !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') return 'record'
  return 'none'
}

/**
 * Talking instead of typing. With speech recognition (Chrome, Edge, Safari) the words appear as
 * they are said and `onText` gets the transcript; elsewhere the audio is recorded and `onAudio`
 * gets the file, for the assistant to listen to.
 */
export function useDictation({ onText, onAudio }: { onText: (text: string) => void; onAudio: (audio: File) => void }) {
  const [mode] = useState<DictationMode>(dictationMode)
  const [active, setActive] = useState(false)
  const [finalText, setFinalText] = useState('')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const recognition = useRef<Recognition | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const finalRef = useRef('')
  const callbacks = useRef({ onText, onAudio })

  useEffect(() => {
    callbacks.current = { onText, onAudio }
  }, [onText, onAudio])

  useEffect(
    () => () => {
      recognition.current?.stop()
      if (recorder.current?.state === 'recording') recorder.current.stop()
    },
    [],
  )

  function start() {
    setError('')
    if (mode === 'speech') {
      const Constructor = recognitionConstructor()!
      const instance = new Constructor()
      instance.lang = 'es-AR'
      instance.continuous = true
      instance.interimResults = true
      finalRef.current = ''
      setFinalText('')
      setInterim('')
      instance.onresult = (event) => {
        let pending = ''
        for (let index = event.resultIndex; index < event.results.length; index++) {
          const result = event.results[index]
          if (result.isFinal) finalRef.current = `${finalRef.current} ${result[0].transcript}`.trim()
          else pending += result[0].transcript
        }
        setFinalText(finalRef.current)
        setInterim(pending)
      }
      instance.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') setError('Necesitamos permiso para usar el micrófono.')
        else if (event.error !== 'no-speech' && event.error !== 'aborted') setError('El dictado se cortó. Probá de nuevo.')
      }
      instance.onend = () => {
        setActive(false)
        setInterim('')
        const text = finalRef.current.trim()
        finalRef.current = ''
        setFinalText('')
        if (text) callbacks.current.onText(text)
      }
      recognition.current = instance
      instance.start()
      setActive(true)
      return
    }
    if (mode === 'record') {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(
        (stream) => {
          const chunks: Blob[] = []
          const instance = new MediaRecorder(stream)
          instance.ondataavailable = (event) => {
            if (event.data.size > 0) chunks.push(event.data)
          }
          instance.onstop = () => {
            stream.getTracks().forEach((track) => track.stop())
            setActive(false)
            if (chunks.length === 0) return
            const type = instance.mimeType || 'audio/webm'
            const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
            const stamp = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')
            callbacks.current.onAudio(new File(chunks, `Audio grabado ${stamp}.${extension}`, { type }))
          }
          recorder.current = instance
          instance.start()
          setActive(true)
        },
        () => setError('Necesitamos permiso para usar el micrófono.'),
      )
    }
  }

  function stop() {
    recognition.current?.stop()
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  return { mode, active, transcript: `${finalText} ${interim}`.trim(), error, start, stop }
}
