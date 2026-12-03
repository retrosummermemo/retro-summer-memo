import { useState } from 'react'

export type ReaderAccount = { email: string; onSignOut: () => Promise<void> }

export function SignOutButton({ account, className }: { account: ReaderAccount; className: string }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function signOut() {
    setBusy(true)
    setFailed(false)
    try {
      await account.onSignOut()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return <>
    <button type="button" className={className} title={account.email} disabled={busy} onClick={() => void signOut()}>{busy ? 'Cerrando sesión…' : 'Cerrar sesión'}</button>
    {failed ? <p className="signout-error" role="alert">No se pudo cerrar la sesión. Volvé a intentar.</p> : null}
  </>
}
