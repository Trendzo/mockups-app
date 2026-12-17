import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View,
} from 'react-native';
import { launchCamera } from 'react-native-image-picker';
import { AppText, Banner, PrimaryButton, Screen } from '../components';
import type { ScreenProps } from '../navigation/types';
import {
  adoptProductChatMockups, createProductChat, discardProductChatMockups,
  generateProductChatMockups, getProductChat, listProductChats, publishProductChat,
  sendProductChatMessage, type DraftMissing, type ProductChatAction, type ProductChatChip, type ProductChatSession,
} from '../api/catalogManagement';
import { errorMessage } from '../api/request';
import { colors, radii, spacing } from '../theme/theme';
import { ensureCameraPermission, openAppSettings } from '../utils/permissions';
import { usePermissions } from '../utils/usePermission';
import { useIsGuest } from '../store/guest';
import { openDraftInWizard } from '../utils/openDraft';
import {
  pickAndUploadWithPreviews, uploadLocalWithPreview, type UploadedPhoto,
} from './ProductWizard/pickImages';
import { BrowseSheet } from './ProductChat/BrowseSheet';
import { Composer, useBottomSpace } from './ProductChat/Composer';
import { MessageList } from './ProductChat/MessageList';
import { ChatHeader } from './ProductChat/ChatHeader';
import { DetectedCard } from './ProductChat/DetectedCard';
import { DraftHeader } from './ProductChat/DraftHeader';
import { EmptyState } from './ProductChat/EmptyState';
import { rememberPreview } from './ProductChat/Photo';
import { ProductsSheet, sessionTitle } from './ProductChat/ProductsSheet';
import { PromptPanel } from './ProductChat/PromptPanel';
import { ReadyCard } from './ProductChat/ReadyCard';
import { StudioSheet } from './ProductChat/StudioSheet';
import { VariantGrid } from './ProductChat/VariantGrid';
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
  const [studioOpen, setStudioOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [busy, setBusyState] = useState<Busy>('loading');
  // A ref mirrors `busy` so an async handler that outlives a render still sees the live value.
  const busyRef = useRef<Busy>('loading');
  const setBusy = (next: Busy) => { busyRef.current = next; setBusyState(next); };
  const sessionRef = useRef<ProductChatSession | null>(null);
  sessionRef.current = session;
  const [error, setError] = useState<string | null>(null);
  const { can } = usePermissions();
  const isGuest = useIsGuest();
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
        // One chat per product: reopen the latest unfinished one, or start a fresh chat so a
        // published product's conversation is never reused for the next one.
        const unfinished = sessions.find(item => !item.isPublished);
        setSession(unfinished ? await getProductChat(unfinished.id) : await createProductChat());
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

  /** Photos of a different product go to their own chat, so one conversation never holds two products. */
  const splitOff = async (urls: string[]) => {
    if (busyRef.current || !urls.length) return;
    setBusy('loading');
    setError(null);
    try {
      const created = await createProductChat();
      const next = await sendProductChatMessage(created.id, { text: '', imageUrls: urls });
      setSession(next);
      setRecent(items => [next, ...items.filter(item => item.id !== next.id)]);
      setText('');
      setPhotos([]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const showProducts = () => {
    setProductsOpen(true);
    listProductChats().then(setRecent).catch(() => { /* Keep the list we have. */ });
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
  const addPhotos = async (pick: (room: number) => Promise<UploadedPhoto[]>) => {
    if (busyRef.current || published) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) { setError(`You can add up to ${MAX_PHOTOS} photos.`); return; }
    setBusy('uploading');
    setError(null);
    let picked: UploadedPhoto[] = [];
    try { picked = await pick(room); }
    catch (e) { setError(`Photo upload failed: ${errorMessage(e)}`); }
    finally { setBusy(null); }
    if (!picked.length) return;
    // Remember each local file so the thumbnail shows at once and survives a slow or unreachable upload URL.
    picked.forEach(photo => rememberPreview(photo.remoteUrl, photo.localUri));
    const uploaded = picked.map(photo => photo.remoteUrl);
    const current = sessionRef.current;
    if (!current || current.prompt?.kind === 'photos') await turn({ text: '', imageUrls: uploaded });
    else setPhotos(items => [...items, ...uploaded].slice(0, MAX_PHOTOS));
  };

  const fromGallery = () => addPhotos(room => pickAndUploadWithPreviews(room));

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
    return uri ? [await uploadLocalWithPreview(uri)] : [];
  });

  const tapChip = (chip: ProductChatChip) => turn({ text: chip.label, action: chip.action });
  const answerGrid = (action: Extract<ProductChatAction, { type: 'grid' }>, label: string) =>
    turn({ text: label, action });
  const editField = (field: string) => turn({ text: `Change ${field}`, action: { type: 'edit', field } });
  const fixMissing = (item: DraftMissing) => {
    if (item.id === 'photos') { void fromGallery(); return; }
    if (item.action) void turn({ text: item.label, action: item.action });
  };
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

  /** Throw away a failed or stalled job and start the same kind again. */
  const retryMockup = async () => {
    if (!session || busyRef.current) return;
    const { mode } = session.mockupJob ?? { mode: 'without_model' as const };
    const gender = session.draft?.gender === 'him' ? 'him' : 'her';
    setBusy('discarding');
    setError(null);
    try {
      setSession(await discardProductChatMockups(session.id));
      setBusy('generating');
      setSession(await generateProductChatMockups(session.id, { mode, ...(mode === 'with_model' && { modelGender: gender }) }));
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  };

  const toggleMockup = (url: string) => setSelectedMockups(current =>
    current.includes(url) ? current.filter(item => item !== url) : [...current, url]);

  const prompt = session?.prompt ?? null;
  const placeholder = prompt?.hint ?? (!voice.available ? 'Type your answer…' : 'Type or tap the mic');
  const lastIsAssistant = session?.messages.at(-1)?.role === 'assistant';
  const bottomSpace = useBottomSpace();
  const draft = session?.draft ?? null;
  // The draft card below carries the product's name; the header stays short so its buttons have room.
  const headerTitle = 'Add a product';
  const headerSubtitle = published ? 'Live' : 'Products · Beta';
  const showStudio = !published && (!!session?.mockupJob || (canGenerateMockups && !!draft && draft.photoCount > 0));
  const emptyStart = !!prompt && prompt.kind === 'photos' && !draft?.photoCount && (session?.messages.length ?? 0) <= 1;
  const showPrompt = !!prompt && !published && lastIsAssistant && !pending;
  const thinking = busy === 'sending' ? (pending?.imageUrls.length ? 'Reading your photos…' : 'Thinking…') : null;
  // Server-side reasons publishing is refused that are not a missing field (e.g. studio photos awaiting review).
  const blockers = session?.readiness && !session.readiness.canPublish
    ? session.readiness.publishIssues.map(issue => issue.message) : [];
  const ready = !!session?.readiness?.canPublish && !published && (!prompt || prompt.kind === 'review');

  return (
    <Screen edges={['top']} padded={false}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ChatHeader title={headerTitle} subtitle={headerSubtitle} job={session?.mockupJob ?? null}
          showStudio={showStudio} onBack={() => navigation.goBack()} onStudio={() => setStudioOpen(true)}
          onProducts={showProducts} />

        {draft && !published ? (
          <DraftHeader draft={draft} blockers={blockers} disabled={!!busy} onMissing={fixMissing}
            onOpenEditor={() => {
              const id = session?.listingId;
              if (!id) return;
              if (isGuest) openDraftInWizard(navigation, id).catch(e => setError(errorMessage(e)));
              else navigation.navigate('ProductDetail', { id });
            }} />
        ) : null}
        {error ? <View style={styles.notice}><Banner tone="danger" title="Couldn't complete that action" message={error} /></View> : null}

        <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.messages}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: !!session && !busy })}>
          {busy === 'loading' ? <ActivityIndicator color={colors.ink} /> : null}
          {emptyStart && !pending && !thinking ? (
            <EmptyState disabled={!!busy} onCamera={fromCamera} onGallery={fromGallery} />
          ) : session ? (
            <MessageList messages={session.messages} pending={pending} thinking={thinking} />
          ) : null}
          {showPrompt && prompt.kind === 'detected' ? (
            <DetectedCard prompt={prompt} disabled={!!busy} onChip={tapChip} onEdit={editField} onSplit={splitOff} />
          ) : null}
          {showPrompt && prompt.kind === 'variantGrid' && prompt.grid ? (
            <VariantGrid key={`${session?.id}-${prompt.grid.colors.map(c => c.name).join('|')}`}
              grid={prompt.grid} disabled={!!busy} onSubmit={answerGrid} />
          ) : null}
          {ready ? (
            <ReadyCard draft={draft} busy={busy === 'publishing' ? busy : busy ? 'other' : null} onPublish={publish} />
          ) : null}
        </ScrollView>

        {showPrompt && prompt.kind !== 'detected' && prompt.kind !== 'photos'
          && !(prompt.kind === 'variantGrid' && prompt.grid) ? (
          <PromptPanel prompt={prompt} disabled={!!busy} onChip={tapChip} onBrowse={setBrowse}
            onSkip={skip} onSkipAll={skipAll} {...(draft && draft.photoCount === 0 ? { onAddPhotos: fromGallery } : {})} />
        ) : null}

        {published ? (
          <View style={[styles.done, { paddingBottom: bottomSpace }]}>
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
      <StudioSheet visible={studioOpen} onClose={() => setStudioOpen(false)} job={session?.mockupJob ?? null}
        selected={selectedMockups} busy={busy === 'adopting' || busy === 'discarding' ? busy : busy ? 'other' : null}
        onGenerate={generate} onToggle={toggleMockup} onAdopt={adoptMockups} onDiscard={discardMockups}
        onRetry={retryMockup} />
      <ProductsSheet visible={productsOpen} onClose={() => setProductsOpen(false)} sessions={recent}
        currentId={session?.id} onOpen={id => { void open(id); }} onNew={start} />
      <BrowseSheet kind={browse} onClose={() => setBrowse(null)} onPick={pickFromBrowse} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  notice: { paddingHorizontal: spacing.md },
  messages: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg, gap: spacing.md },
  done: { padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.hairline },
});
