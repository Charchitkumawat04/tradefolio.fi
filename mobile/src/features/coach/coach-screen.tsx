import { useEffect, useRef, useState } from 'react'
import { Modal, Pressable, TextInput, View } from 'react-native'

import { useSignedIn } from '@/features/auth/sign-in-panel'
import { DiaryLocked } from '@/features/discipline/paywall'
import { useDiaryAccess } from '@/features/discipline/use-access'
import { getLocal, setLocal } from '@/features/local/local-store'
import { color, font, radius, space } from '@/theme/tokens'
import { MIN_TOUCH } from '@/ui/shared-sizes'
import { Button, Notice, Screen, type ScrollHandle } from '@/ui/primitives'
import { useKeyboardHeight } from '@/ui/tab-bar'
import { T } from '@/ui/text'

import {
  addReply,
  addUser,
  canSend,
  type ChatMessage,
  CLEAR_CHAT,
  type CoachFailure,
  coachFailure,
  CONSENT_NO,
  CONSENT_TEXT,
  CONSENT_YES,
  dropConsent,
  giveConsent,
  hasConsent,
  initialChat,
  MAX_CHARS,
  requestBody,
  RETRY,
  SEND,
  UNDER_INPUT,
} from './coach'
import { postCoach } from './coach-api'

// T-PD-28 B: the diary coach. A chat about the user's own plan, diary and paper trades (T-PD-27 §B). The conversation
// lives in this screen's memory only; "Clear chat" or leaving the screen drops it. Before the first send on this device
// the consent sheet asks; "Continue" is stored locally.

export function CoachScreen() {
  const access = useDiaryAccess()
  const { session } = useSignedIn()
  const [serverLocked, setServerLocked] = useState(false)
  if (access !== 'open') return <DiaryLocked access={access} />
  if (serverLocked) return <DiaryLocked access="locked" />
  if (!session) return <DiaryLocked access="sign_in" />
  // T-PD-30 (finding 7): keyed by wallet, so another wallet starts with a cleared chat and its own consent.
  return <CoachChat key={session.address} onLocked={() => setServerLocked(true)} token={session.token} wallet={session.address} />
}

function CoachChat({ token, wallet, onLocked }: { token: string; wallet: string; onLocked: () => void }) {
  const [chat, setChat] = useState<ChatMessage[]>(initialChat)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<CoachFailure | null>(null)
  const [asking, setAsking] = useState(false)
  // A reply that arrives after "Clear chat" belongs to the old conversation and is dropped.
  const generation = useRef(0)
  // T-PD-35: the newest message stays in view above the input row: on each new message, while waiting, and when the
  // keyboard opens or closes (the list's room changes).
  const scroll = useRef<ScrollHandle>(null)
  const keyboardH = useKeyboardHeight()
  useEffect(() => {
    const id = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50)
    return () => clearTimeout(id)
  }, [chat.length, busy, keyboardH, failure])

  async function send(c: ChatMessage[]) {
    const gen = generation.current
    setBusy(true)
    setFailure(null)
    try {
      const r = await postCoach(token, requestBody(c))
      if (gen === generation.current) setChat(addReply(c, r.reply, r.replySig))
    } catch (e) {
      if (gen !== generation.current) return
      const f = coachFailure(e)
      if (f.kind === 'locked') onLocked()
      else if (f.kind === 'reset') {
        // T-PD-32: the server refused the history: the chat starts over, and says so. A late reply is dropped.
        generation.current += 1
        setChat(initialChat())
        setFailure(f)
        setBusy(false)
      } else if (f.kind === 'consent') {
        setLocal({ coachConsents: dropConsent(getLocal().coachConsents, wallet) })
        setAsking(true)
      } else setFailure(f)
    } finally {
      if (gen === generation.current) setBusy(false)
    }
  }

  function submit() {
    if (!canSend(draft, busy)) return
    if (!hasConsent(getLocal().coachConsents, wallet)) {
      setAsking(true)
      return
    }
    const c = addUser(chat, draft)
    setChat(c)
    setDraft('')
    void send(c)
  }

  function clear() {
    generation.current += 1
    setChat(initialChat())
    setFailure(null)
    setBusy(false)
  }

  const footer = (
    <View
      style={{
        backgroundColor: color.paper,
        borderTopColor: color.line,
        borderTopWidth: 1,
        gap: space[2],
        paddingBottom: space[3],
        paddingHorizontal: space.gutter,
        paddingTop: space[3],
      }}
    >
      <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: space[2] }}>
        <TextInput
          accessibilityLabel="Message to the AI Coach"
          maxLength={MAX_CHARS}
          multiline
          onChangeText={setDraft}
          placeholder="Write a message"
          placeholderTextColor={color.muted}
          style={{
            borderColor: color.lineStrong,
            borderRadius: radius.md,
            borderWidth: 1,
            color: color.ink,
            flex: 1,
            fontFamily: font.sans,
            fontSize: 16,
            maxHeight: 120,
            minHeight: MIN_TOUCH,
            paddingHorizontal: space[3],
            paddingVertical: 10,
          }}
          value={draft}
        />
        <Button disabled={!canSend(draft, busy)} label={SEND} loading={busy} onPress={submit} />
      </View>
      <T variant="meta">{UNDER_INPUT}</T>
    </View>
  )

  return (
    <Screen footer={footer} gap={space[3]} scrollRef={scroll} surface="sunk">
      <View style={{ alignItems: 'flex-end' }}>
        <Button disabled={chat.length <= 1 && !failure} label={CLEAR_CHAT} onPress={clear} variant="text" />
      </View>
      {chat.map((m, i) => (
        <Bubble key={i} m={m} />
      ))}
      {busy ? <T variant="meta">Writing a reply…</T> : null}
      {failure ? (
        <Notice
          action={failure.retry ? <Button label={RETRY} onPress={() => void send(chat)} variant="secondary" /> : undefined}
          icon={failure.kind === 'no_reply' ? 'wifi-off' : 'info'}
          title={failure.text}
          tone={failure.kind === 'no_reply' || failure.kind === 'other' ? 'warning' : 'neutral'}
        />
      ) : null}
      <ConsentSheet
        onNo={() => setAsking(false)}
        onYes={() => {
          setLocal({ coachConsents: giveConsent(getLocal().coachConsents, wallet) })
          setAsking(false)
          submit()
        }}
        visible={asking}
      />
    </Screen>
  )
}

function Bubble({ m }: { m: ChatMessage }) {
  const mine = m.role === 'user'
  return (
    <View
      accessibilityLabel={`${mine ? 'You' : 'AI Coach'}: ${m.content}`}
      accessible
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        backgroundColor: mine ? color.brandTint : color.paper,
        borderRadius: radius.md,
        maxWidth: '86%',
        paddingHorizontal: space[4],
        paddingVertical: space[3],
      }}
    >
      <T selectable variant="note">
        {m.content}
      </T>
    </View>
  )
}

function ConsentSheet({ visible, onYes, onNo }: { visible: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <Modal animationType="slide" onRequestClose={onNo} transparent visible={visible}>
      <Pressable accessibilityLabel={CONSENT_NO} onPress={onNo} style={{ backgroundColor: 'rgba(11,42,34,0.35)', flex: 1 }} />
      <View
        accessibilityViewIsModal
        style={{
          backgroundColor: color.paper,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          gap: space[4],
          padding: space[5],
          paddingBottom: space[8],
        }}
      >
        <T accessibilityRole="header" variant="body">
          {CONSENT_TEXT}
        </T>
        <Button label={CONSENT_YES} onPress={onYes} />
        <Button label={CONSENT_NO} onPress={onNo} variant="secondary" />
      </View>
    </Modal>
  )
}
