import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components';
import type { ProductChatMessage } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { Photo } from './Photo';

const TEXT = { fontSize: 15, lineHeight: 21 } as const;

/** The conversation so far. Photos a retailer sent show as thumbnails inside their message. */
export function MessageList({ messages, pending, thinking }: {
  messages: ProductChatMessage[];
  /** The message being sent right now, shown before the server confirms it. */
  pending: { text: string; imageUrls: string[] } | null;
  /** What the assistant is doing while a turn runs, e.g. "Reading your photos…"; null when idle. */
  thinking: string | null;
}) {
  return (
    <>
      {messages.map((message, index) => (
        <Bubble key={`${message.at}-${index}`} role={message.role} text={message.text} imageUrls={message.imageUrls} />
      ))}
      {pending ? <Bubble role="user" text={pending.text} imageUrls={pending.imageUrls} /> : null}
      {thinking !== null ? (
        <View style={[styles.bubble, styles.bot, styles.thinking]} accessibilityLabel="The assistant is working">
          <View style={styles.dots}>
            {[0.35, 0.6, 1].map(opacity => <View key={opacity} style={[styles.dot, { opacity }]} />)}
          </View>
          <AppText variant="meta" color={colors.meta}>{thinking}</AppText>
        </View>
      ) : null}
    </>
  );
}

function Bubble({ role, text, imageUrls }: { role: 'user' | 'assistant'; text: string; imageUrls?: string[] | undefined }) {
  const mine = role === 'user';
  const photos = imageUrls?.slice(0, 6) ?? [];
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.bot]}>
      {photos.length ? (
        <View style={styles.thumbs}>
          {photos.map(url => (
            <Photo key={url} url={url} style={photos.length === 1 ? styles.single : styles.thumb} label="Photo you sent" />
          ))}
          {(imageUrls?.length ?? 0) > 6 ? (
            <View style={[styles.thumb, styles.more]}>
              <AppText variant="bodyMedium" color={colors.accentInk}>+{(imageUrls?.length ?? 0) - 6}</AppText>
            </View>
          ) : null}
        </View>
      ) : null}
      {text ? <AppText variant="body" color={mine ? colors.accentInk : colors.ink} style={TEXT}>{text}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.md, borderRadius: radii.card, gap: spacing.sm, maxWidth: '86%' },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.ink, borderBottomRightRadius: 6 },
  bot: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.ink },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  thumb: { width: 76, height: 96, borderRadius: radii.sm, backgroundColor: colors.hairline },
  single: { width: 160, height: 200, borderRadius: radii.sm, backgroundColor: colors.hairline },
  more: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
});
