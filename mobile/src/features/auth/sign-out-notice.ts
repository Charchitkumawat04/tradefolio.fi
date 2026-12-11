// The notice shown after a sign-out whose server revoke or local secure delete did not complete (review A03, T-A5-14
// UX04). Pure, so a test covers each case; the screens render it with <SignOutNotices> wherever the user can sign out.

export interface SignOutNotice {
  title: string
  body: string
  tone: 'neutral' | 'warning'
  icon: 'info' | 'circle-alert'
}

export function signOutNotice(flags: { localOnly: boolean; clearFailed: boolean }): SignOutNotice | null {
  if (flags.clearFailed) {
    return {
      body: flags.localOnly
        ? 'The app is signed out, but the saved sign-in could not be deleted from this device and the server could not confirm it ended the session. It will stop working by itself within 24 hours. Restart the app and sign out again.'
        : 'The app is signed out and the server ended the session, but the saved copy could not be deleted from this device. It cannot be used again. Restart the app and sign out again to remove it.',
      icon: 'circle-alert',
      title: 'Could not clear the session on this device',
      tone: 'warning',
    }
  }
  if (flags.localOnly) {
    return {
      body: 'You are signed out on this device. The server could not confirm it ended the session, so it will stop working by itself within 24 hours.',
      icon: 'info',
      title: 'Signed out on this device only',
      tone: 'neutral',
    }
  }
  return null
}
