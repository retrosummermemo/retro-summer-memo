import { useEffect, useState } from 'react'
import type { ResumeDocument } from '../../../domain/model'
import { EmptyState, ReaderLink, type AssistantContext, type Navigate } from './ReaderShared'
import { ApplicationsTracker } from './applications/ApplicationsTracker'
import { ApplicationWorkspace } from './applications/ApplicationWorkspace'
import '../../applications.css'

export function ApplicationsReader({
  document: doc,
  applicationId,
  navigate,
  assistant,
  onUpdateDocument,
}: {
  document: ResumeDocument
  applicationId?: string
  navigate: Navigate
  assistant: AssistantContext
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  if (!applicationId) {
    return (
      <ApplicationsTracker
        document={doc}
        navigate={navigate}
        assistant={assistant}
        onUpdateDocument={onUpdateDocument}
      />
    )
  }

  const selected = doc.applications.find((item) => item.id === applicationId)

  return (
    <main className="reader-page tracker-page" id="reader-content" tabIndex={-1}>
      {selected ? (
        <ApplicationWorkspace
          key={selected.id}
          application={selected}
          document={doc}
          navigate={navigate}
          assistant={assistant}
          now={now}
          onUpdateDocument={onUpdateDocument}
        />
      ) : (
        <>
          <ReaderLink to={{ view: 'applications' }} navigate={navigate} className="reader-back">
            ← Postulaciones
          </ReaderLink>
          <EmptyState icon="applications" title="Esta postulación no está disponible">
            <p>Puede haberse eliminado o pertenecer a otra cuenta.</p>
            <ReaderLink to={{ view: 'applications' }} navigate={navigate} className="reader-button">
              Volver a Postulaciones
            </ReaderLink>
          </EmptyState>
        </>
      )}
    </main>
  )
}
