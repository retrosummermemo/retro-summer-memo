import type { ResumeDocument } from '../../../domain/model'
import { onboardingCompletion } from '../../../domain/onboardingImport'
import { ReaderLink, type Navigate } from './ReaderShared'
import { WorkspaceIcon } from './WorkspaceIcon'
import '../onboarding/onboarding.css'

/** Compact resume banner shown in workspace views when onboarding isn't finished yet. */
export function MasterOnboarding({ document: doc, navigate }: { document: ResumeDocument; navigate: Navigate }) {
  const status = onboardingCompletion(doc)
  if (status.finished) return null

  return (
    <section className="onboard-resume-bar" aria-labelledby="master-onboarding-title">
      <div className="onboard-resume-info">
        <span className="onboard-resume-badge">{status.completedCount}/3</span>
        <div>
          <strong id="master-onboarding-title">Completá tu perfil profesional</strong>
          <small>Sumá tu experiencia, tus enlaces o continuá la conversación desde ChatGPT o Claude.</small>
        </div>
      </div>
      <ReaderLink to={{ view: 'onboarding' }} navigate={navigate} className="reader-button is-primary">
        <WorkspaceIcon name="sparkle" size={15} />
        Continuar onboarding
      </ReaderLink>
    </section>
  )
}
