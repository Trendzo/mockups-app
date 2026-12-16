import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from '../../components';
import type { ProductChatMessage } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { Photo } from './Photo';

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
        <View style={[styles.bubble, styles.bot, styles.thinking]} accessibilityLabel="The assistant is typing">
          <ActivityIndicator color={colors.ink} />
          <AppText variant="meta" color={colors.meta}>{thinking}</AppText>
        </View>
      ) : null}
    </>
  );
}

function Bubble({ role, text, imageUrls }: { role: 'user' | 'assistant'; text: string; imageUrls?: string[] | undefined }) {
  const mine = role === 'user';
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.bot]}>
      <AppText variant="meta" color={mine ? colors.accentSub : colors.meta}>
        {mine ? 'You' : 'Product assistant'}
      </AppText>
      {imageUrls?.length ? (
        <View style={styles.thumbs}>
          {imageUrls.slice(0, 6).map(url => (
            <Photo key={url} url={url} style={styles.thumb} label="Photo you sent" />
          ))}
          {imageUrls.length > 6 ? (
            <View style={[styles.thumb, styles.more]}>
              <AppText variant="bodyMedium" color={colors.accentInk}>+{imageUrls.length - 6}</AppText>
            </View>
          ) : null}
        </View>
      ) : null}
      {text ? <AppText variant="body" color={mine ? colors.accentInk : colors.ink}>{text}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { padding: spacing.md, borderRadius: radii.card, gap: spacing.xs, maxWidth: '88%' },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.ink },
  bot: { alignSelf: 'flex-start', backgroundColor: colors.surface },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  thumb: { width: 64, height: 80, borderRadius: radii.sm, backgroundColor: colors.hairline },
  more: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
});
