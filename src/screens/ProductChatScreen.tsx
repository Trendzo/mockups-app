import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View,
} from 'react-native';
import { launchCamera } from 'react-native-image-picker';
import {
  AppText, Banner, PressableScale, PrimaryButton, Screen, ScreenHeader,
} from '../components';
import type { ScreenProps } from '../navigation/types';
import {
  adoptProductChatMockups, createProductChat, discardProductChatMockups,
  generateProductChatMockups, getProductChat, listProductChats, publishProductChat,
  sendProductChatMessage, type ProductChatAction, type ProductChatChip, type ProductChatSession,
} from '../api/catalogManagement';
import { errorMessage } from '../api/request';
import { colors, radii, spacing } from '../theme/theme';
import { ensureCameraPermission, openAppSettings } from '../utils/permissions';
import { usePermissions } from '../utils/usePermission';
import { pickAndUploadImages, uploadLocalImage } from './ProductWizard/pickImages';
import { BrowseSheet } from './ProductChat/BrowseSheet';
import { Composer } from './ProductChat/Composer';
import { MessageList } from './ProductChat/MessageList';
import { MockupPanel } from './ProductChat/MockupPanel';
import { ProgressHeader } from './ProductChat/ProgressHeader';
import { PromptPanel } from './ProductChat/PromptPanel';
import { ReviewCard } from './ProductChat/ReviewCard';
import { useVoiceRecorder } from './ProductChat/useVoiceRecorder';

const MAX_PHOTOS = 20;

type Busy = 'loading' | 'sending' | 'uploading' | 'publishing' | 'generating' | 'adopting' | 'discarding' | null;

export function ProductChatScreen({ navigation }: ScreenProps<'ProductChat'>) {
  const scroll = useRef<ScrollView>(null);
  const [recent, setRecent] = useState<ProductChatSession[]>([]);
  const [session, setSession] = useState<ProductChatSession | null>(null);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [pending, setPending] = useState<{ text: string; imageUrls: string[] } | null>(null);
  const [selectedMockups, setSelectedMockups] = useState<string[]>([]);
  const [browse, setBrowse] = useState<'category' | 'brand' | null>(null);
  const [busy, setBusyState] = useState<Busy>('loading');
  // A ref mirrors `busy` so an async handler that outlives a render still sees the live value.
  const busyRef = useRef<Busy>('loading');
  const setBusy = (next: Busy) => { busyRef.current = next; setBusyState(next); };
  const sessionRef = useRef<ProductChatSession | null>(null);
  sessionRef.current = session;
  const [error, setError] = useState<string | null>(null);
  const { can } = usePermissions();
  const canGenerateMockups = can('ai_catalog.generate');

  /** The open chat, creating one first if there is none yet (voice and photos need an id). */
  const ensureSession = useCallback(async (): Promise<ProductChatSession> => {
    const current = sessionRef.current;
    if (current) return current;
    const created = await createProductChat();
    sessionRef.current = created;
    setSession(created);
    setRecent(items => [created, ...items]);
    return created;
  }, []);

  const voice = useVoiceRecorder(
    async () => (await ensureSession()).id,
    transcript => setText(current => (current.trim() ? `${current.trim()} ${transcript}` : transcript)),
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const sessions = await listProductChats();
        if (!mounted) return;
        setRecent(sessions);
        // Reopen the latest chat, or start the first one so the opening question is on screen.
        setSession(sessions[0] ? await getProductChat(sessions[0].id) : await createProductChat());
      } catch (e) {
        if (mounted) setError(errorMessage(e));
      } finally {
        if (mounted) setBusy(null);
      }
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const job = session?.mockupJob;
    if (!session || !job || !['queued', 'processing'].includes(job.status)) return;
    const id = session.id;
    let active = true;
    const timer = setInterval(() => {
      getProductChat(id).then(next => {
        if (active) setSession(current => current?.id === id ? next : current);
      }).catch(() => { /* Keep the current job state and retry on the next poll. */ });
    }, 6000);
    return () => { active = false; clearInterval(timer); };
  }, [session]);

  useEffect(() => {
    const job = session?.mockupJob;
    setSelectedMockups(job?.status === 'ready' ? job.outputUrls : []);
  }, [session?.mockupJob]);

  const published = !!session?.isPublished;

  const start = async () => {
    if (busyRef.current) return;
    setBusy('loading');
    setError(null);
    try {
      const next = await createProductChat();
      setSession(next);
      setRecent(items => [next, ...items]);
      setText('');
      setPhotos([]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const open = async (id: string) => {
    if (busyRef.current) return;
    setBusy('loading');
    setError(null);
    try { setSession(await getProductChat(id)); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  };

  /**
   * One conversational turn. Typed text and staged photos go together; a chip tap sends only its
   * action (the server applies it without the model), and leaves anything typed alone.
   */
  const turn = async (args: { text: string; action?: ProductChatAction; imageUrls?: string[] }) => {
    if (busyRef.current || published) return;
    const imageUrls = args.imageUrls ?? (args.action ? [] : photos);
    const message = args.text.trim();
    if (!message && !imageUrls.length && !args.action) return;
    setBusy('sending');
    setError(null);
    setPending({
      text: message || (imageUrls.length ? `Added ${imageUrls.length} photo${imageUrls.length === 1 ? '' : 's'}` : ''),
      imageUrls,
    });
    try {
      const active = await ensureSession();
      const next = await sendProductChatMessage(active.id, {
        text: message, imageUrls, ...(args.action ? { action: args.action } : {}),
      });
      setSession(next);
      setRecent(items => [next, ...items.filter(item => item.id !== next.id)]);
      if (next.lastTurnSucceeded !== false) {
        if (!args.action) { setText(''); setPhotos([]); }
        else if (args.imageUrls) setPhotos([]);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(null);
      setBusy(null);
    }
  };

  /** Upload photos from `pick`; on the photos question they are sent straight away, otherwise staged. */
  const addPhotos = async (pick: (room: number) => Promise<string[]>) => {
    if (busyRef.current || published) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) { setError(`You can add up to ${MAX_PHOTOS} photos.`); return; }
    setBusy('uploading');
    setError(null);
    let uploaded: string[] = [];
    try { uploaded = await pick(room); }
    catch (e) { setError(`Photo upload failed: ${errorMessage(e)}`); }
    finally { setBusy(null); }
    if (!uploaded.length) return;
    const current = sessionRef.current;
    if (!current || current.prompt?.kind === 'photos') await turn({ text: '', imageUrls: uploaded });
    else setPhotos(items => [...items, ...uploaded].slice(0, MAX_PHOTOS));
  };

  const fromGallery = () => addPhotos(room => pickAndUploadImages(room));

  const fromCamera = () => addPhotos(async () => {
    const access = await ensureCameraPermission();
    if (access !== 'granted') {
      if (access === 'blocked') openAppSettings();
      throw new Error(access === 'blocked'
        ? 'Camera access is turned off for this app. Allow it in Settings to take photos.'
        : 'Camera permission is needed to take a photo.');
    }
    const shot = await launchCamera({ mediaType: 'photo', quality: 0.9, saveToPhotos: false });
    if (shot.didCancel) return [];
    if (shot.errorCode) throw new Error(shot.errorMessage ?? 'The camera could not take a photo');
    const uri = shot.assets?.[0]?.uri;
    return uri ? [await uploadLocalImage(uri)] : [];
  });

  const tapChip = (chip: ProductChatChip) => turn({ text: chip.label, action: chip.action });
  const skip = () => {
    const field = session?.prompt?.field;
    if (field) void turn({ text: 'Skip', action: { type: 'skip', field } });
  };
  const skipAll = () => turn({ text: 'Skip all, review now', action: { type: 'skip_all' } });
  const pickFromBrowse = (id: string, label: string) => {
    const field = session?.prompt?.field;
    setBrowse(null);
    if (field) void turn({ text: label, action: { type: 'answer', field, value: id } });
  };

  const publish = async () => {
    if (!session || busyRef.current) return;
    setBusy('publishing');
    setError(null);
    try { setSession(await publishProductChat(session.id)); }
    catch (e) {
      setError(errorMessage(e));
      try { setSession(await getProductChat(session.id)); } catch { /* Keep last known state. */ }
    } finally { setBusy(null); }
  };

  const refresh = async () => { if (session) await open(session.id); };

  const generate = (mode: 'without_model' | 'with_model', modelGender?: 'her' | 'him') => {
    if (!session || busyRef.current || session.mockupJob) return;
    setBusy('generating');
    setError(null);
    generateProductChatMockups(session.id, { mode, ...(modelGender && { modelGender }) })
      .then(next => setSession(next))
      .catch(e => setError(errorMessage(e)))
      .finally(() => setBusy(null));
  };

  const adoptMockups = async () => {
    if (!session || busyRef.current || !selectedMockups.length) return;
    setBusy('adopting');
    setError(null);
    try { setSession(await adoptProductChatMockups(session.id, selectedMockups)); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  };

  const discardMockups = async () => {
    if (!session || busyRef.current) return;
    setBusy('discarding');
    setError(null);
    try { setSession(await discardProductChatMockups(session.id)); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  };

  const toggleMockup = (url: string) => setSelectedMockups(current =>
    current.includes(url) ? current.filter(item => item !== url) : [...current, url]);

  const prompt = session?.prompt ?? null;
  const placeholder = !voice.available ? 'Type your answer…'
    : prompt?.kind === 'number' ? 'Type a number, or tap the mic'
      : 'Type your answer, or tap the mic';
  const lastIsAssistant = session?.messages.at(-1)?.role === 'assistant';

  return (
    <Screen edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <ScreenHeader overline="Products · Beta" title="Chatbot" onBack={() => navigation.goBack()} />
          <PressableScale onPress={start} style={styles.newButton} accessibilityRole="button"
            accessibilityLabel="Start a new product">
            <AppText variant="bodyMedium" color={colors.ink}>New product</AppText>
          </PressableScale>
        </View>

        {recent.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recent}>
            {recent.map(item => (
              <PressableScale key={item.id} onPress={() => open(item.id)}
                style={[styles.recentItem, item.id === session?.id && styles.recentSelected]}>
                <AppText variant="meta" color={colors.ink} numberOfLines={1}>
                  {item.messages.find(m => m.role === 'user')?.text || 'New product'}
                </AppText>
              </PressableScale>
            ))}
          </ScrollView>
        ) : null}

        {prompt && !published ? <ProgressHeader prompt={prompt} /> : null}
        {error ? <View style={styles.notice}><Banner tone="danger" title="Couldn't complete that action" message={error} /></View> : null}

        <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.messages}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          {busy === 'loading' ? <ActivityIndicator color={colors.ink} /> : null}
          {session ? (
            <MessageList messages={session.messages} pending={pending} thinking={busy === 'sending'} />
          ) : null}
          {prompt && !published && lastIsAssistant && !pending ? (
            <PromptPanel prompt={prompt} disabled={!!busy} onChip={tapChip} onBrowse={setBrowse}
              onSkip={skip} onSkipAll={skipAll} onGallery={fromGallery} onCamera={fromCamera} />
          ) : null}
          {session?.mockupJob ? (
            <MockupPanel job={session.mockupJob} selected={selectedMockups}
              busy={busy === 'adopting' || busy === 'discarding' ? busy : busy ? 'other' : null}
              onToggle={toggleMockup} onAdopt={adoptMockups} onDiscard={discardMockups} />
          ) : null}
          {session ? (
            <ReviewCard session={session} canGenerateMockups={canGenerateMockups}
              busy={busy === 'publishing' || busy === 'generating' ? busy : busy ? 'other' : null}
              onRefresh={refresh}
              onOpenProduct={() => session.listingId && navigation.navigate('ProductDetail', { id: session.listingId })}
              onGenerate={generate} onPublish={publish} />
          ) : null}
        </ScrollView>

        {published ? (
          <View style={styles.done}>
            <AppText variant="bodyMedium" color={colors.success}>This product is live.</AppText>
            <PrimaryButton label="Add another product" onPress={start} loading={busy === 'loading'} />
          </View>
        ) : (
          <Composer text={text} onText={setText} photos={photos}
            onRemovePhoto={url => setPhotos(items => items.filter(item => item !== url))}
            busy={!!busy} uploading={busy === 'uploading'} placeholder={placeholder}
            onGallery={fromGallery} onCamera={fromCamera} onSend={() => turn({ text })}
            voice={{ state: voice.state, available: voice.available, start: () => { void voice.start(); },
              stop: () => { void voice.stop(); }, cancel: () => { void voice.cancel(); } }}
            onOpenSettings={openAppSettings} />
        )}
      </KeyboardAvoidingView>
      <BrowseSheet kind={browse} onClose={() => setBrowse(null)} onPick={pickFromBrowse} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: spacing.screenH, paddingBottom: spacing.sm },
  newButton: { alignSelf: 'flex-end', paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  recent: { gap: spacing.sm, paddingHorizontal: spacing.screenH, paddingBottom: spacing.sm },
  recentItem: { maxWidth: 180, padding: spacing.sm, borderRadius: radii.sm, backgroundColor: colors.surface },
  recentSelected: { borderWidth: 1, borderColor: colors.ink },
  notice: { paddingHorizontal: spacing.screenH },
  messages: { paddingHorizontal: spacing.screenH, paddingBottom: spacing.lg, gap: spacing.md },
  done: { padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.hairline },
});
