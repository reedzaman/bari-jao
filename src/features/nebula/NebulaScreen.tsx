import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { usePathname, useRouter } from 'expo-router';

import { AppIconImage } from '@/components/ui/AppImage';
import { AppScreen } from '@/components/ui/AppScreen';
import { vnocImages } from '@/constants/assets';
import { Radius, Shadow, Spacing, palette } from '@/constants/theme';
import { NebulaMessageContent } from '@/features/nebula/components/NebulaMessageContent';
import { useNebulaChat } from '@/features/nebula/hooks/useNebulaChat';
import type { NebulaConnectionState, NebulaConversation, NebulaMessage } from '@/features/nebula/types';
import { useAuth } from '@/features/auth/AuthContext';
import { formatRelativeTime } from '@/utils/format';

const quickPrompts = ['Show unresolved incidents', 'Summarize endpoint health', 'Check server health'];

export function NebulaScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { session } = useAuth();
  const userID = session?.user.username ?? 'vnoc-user';
  const token = session?.token ?? '';
  const screenProgress = useRef(new Animated.Value(0)).current;
  const {
    connectionState,
    conversationError,
    conversations,
    deleteConversation,
    input,
    isAssistantThinking,
    isLoadingConversation,
    messages,
    renameConversation,
    selectConversation,
    sendMessage,
    setInput,
    socketError,
    startNewChat,
  } = useNebulaChat({ token, userID });
  const [isMenuOpen, setMenuOpen] = useState(false);
  const activeSessionTitle = useMemo(() => conversations[0]?.title ?? 'Current chat', [conversations]);

  useEffect(() => {
    if (!pathname.includes('/nebula')) {
      return;
    }

    screenProgress.stopAnimation();
    screenProgress.setValue(0);
    Animated.timing(screenProgress, {
      duration: 260,
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [pathname, screenProgress]);

  function handleClose() {
    setMenuOpen(false);
    screenProgress.stopAnimation();
    Animated.timing(screenProgress, {
      duration: 180,
      toValue: 0,
      useNativeDriver: true,
    }).start(() => router.back());
  }

  return (
    <AppScreen scroll={false} contentStyle={styles.screen} safeTop>
      <Animated.View
        style={[
          styles.screenMotion,
          {
            opacity: screenProgress,
            transform: [
              {
                translateY: screenProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [22, 0],
                }),
              },
            ],
          },
        ]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
          style={styles.keyboard}>
          <NebulaHeader
            connectionState={connectionState}
            onBack={handleClose}
            onMenuPress={() => setMenuOpen(true)}
          />

          <View style={styles.chatBody}>
            {messages.length === 0 ? (
              <NebulaEmptyState error={socketError} />
            ) : (
              <NebulaMessageList messages={messages} sessionTitle={activeSessionTitle} />
            )}
          </View>

          <NebulaQuickPrompts disabled={isAssistantThinking} onSelectPrompt={sendMessage} prompts={quickPrompts} />

          <NebulaComposer
            disabled={isAssistantThinking}
            input={input}
            onChangeInput={setInput}
            onSend={() => sendMessage()}
          />
        </KeyboardAvoidingView>
      </Animated.View>

      <NebulaSideMenu
        conversationError={conversationError}
        conversations={conversations}
        isOpen={isMenuOpen}
        isLoadingConversation={isLoadingConversation}
        onClose={() => setMenuOpen(false)}
        onDeleteConversation={deleteConversation}
        onNewChat={() => {
          startNewChat();
          setMenuOpen(false);
        }}
        onRenameConversation={renameConversation}
        onSelectConversation={(conversation) => {
          void selectConversation(conversation).then(() => setMenuOpen(false));
        }}
      />
    </AppScreen>
  );
}

function NebulaHeader({
  connectionState,
  onBack,
  onMenuPress,
}: {
  connectionState: NebulaConnectionState;
  onBack: () => void;
  onMenuPress: () => void;
}) {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityLabel="Open chat menu"
        accessibilityRole="button"
        onPress={onMenuPress}
        style={styles.iconButton}>
        <AppIconImage accessibilityLabel="Menu" size={22} source={vnocImages.menu} />
      </Pressable>

      <View style={styles.titleBlock}>
        <View style={styles.nameRow}>
          <Text style={styles.title}>nebula</Text>
          <View
            style={[
              styles.onlineDot,
              connectionState === 'connected' ? styles.onlineDotConnected : styles.onlineDotDisconnected,
            ]}
          />
        </View>
        <Text style={styles.subtitle}>{getConnectionLabel(connectionState)}</Text>
      </View>

      <Pressable accessibilityLabel="Close chat" accessibilityRole="button" onPress={onBack} style={styles.iconButton}>
        <AppIconImage accessibilityLabel="Close" size={22} source={vnocImages.close} />
      </Pressable>
    </View>
  );
}

function NebulaSideMenu({
  conversationError,
  conversations,
  isOpen,
  isLoadingConversation,
  onClose,
  onDeleteConversation,
  onNewChat,
  onRenameConversation,
  onSelectConversation,
}: {
  conversationError: string;
  conversations: NebulaConversation[];
  isOpen: boolean;
  isLoadingConversation: boolean;
  onClose: () => void;
  onDeleteConversation: (conversation: NebulaConversation) => void;
  onNewChat: () => void;
  onRenameConversation: (conversation: NebulaConversation, title: string) => void;
  onSelectConversation: (conversation: NebulaConversation) => void;
}) {
  const { width } = useWindowDimensions();
  const menuWidth = Math.round(width * 0.75);
  const [slideValue] = useState(() => new Animated.Value(-1000));
  const [overlayValue] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideValue, {
        duration: 240,
        toValue: isOpen ? 0 : -menuWidth,
        useNativeDriver: true,
      }),
      Animated.timing(overlayValue, {
        duration: 220,
        toValue: isOpen ? 1 : 0,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isOpen, menuWidth, overlayValue, slideValue]);

  return (
    <View style={styles.menuLayer} pointerEvents={isOpen ? 'box-none' : 'none'}>
      <Animated.View style={[styles.menuOverlay, { opacity: overlayValue }]}>
        <Pressable accessibilityLabel="Close chat menu" onPress={onClose} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View
        style={[
          styles.sideMenu,
          {
            transform: [{ translateX: slideValue }],
            width: menuWidth,
          },
        ]}>
        <View style={styles.sideMenuHeader}>
          <Text style={styles.sideMenuTitle}>Chats</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.smallIconButton}>
            <AppIconImage accessibilityLabel="Close" size={18} source={vnocImages.close} />
          </Pressable>
        </View>

        <Pressable accessibilityRole="button" onPress={onNewChat} style={styles.newChatButton}>
          <Text style={styles.newChatText}>New chat</Text>
        </Pressable>

        <ScrollView contentContainerStyle={styles.sessionList} showsVerticalScrollIndicator={false}>
          {conversationError ? (
            <View style={styles.menuErrorBox}>
              <Text style={styles.menuErrorTitle}>Could not connect</Text>
              <Text style={styles.menuErrorText}>{conversationError}</Text>
            </View>
          ) : null}

          {isLoadingConversation ? <Text style={styles.menuHint}>Loading conversation...</Text> : null}

          {conversations.map((conversation) => (
            <ConversationMenuItem
              conversation={conversation}
              key={conversation.conv_id}
              onDelete={() => onDeleteConversation(conversation)}
              onRename={(title) => onRenameConversation(conversation, title)}
              onSelect={() => onSelectConversation(conversation)}
            />
          ))}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function ConversationMenuItem({
  conversation,
  onDelete,
  onRename,
  onSelect,
}: {
  conversation: NebulaConversation;
  onDelete: () => void;
  onRename: (title: string) => void;
  onSelect: () => void;
}) {
  const [isRenaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(conversation.title);

  return (
    <View style={styles.sessionItem}>
      {isRenaming ? (
        <TextInput
          autoFocus
          onBlur={() => {
            onRename(title);
            setRenaming(false);
          }}
          onChangeText={setTitle}
          onSubmitEditing={() => {
            onRename(title);
            setRenaming(false);
          }}
          style={styles.renameInput}
          value={title}
        />
      ) : (
        <Pressable accessibilityRole="button" onPress={onSelect}>
          <Text numberOfLines={1} style={styles.sessionItemTitle}>
            {conversation.title && conversation.title !== 'No title' ? conversation.title : 'Untitled chat'}
          </Text>
          <Text style={styles.sessionItemTime}>{formatRelativeTime(conversation.updated_at)}</Text>
        </Pressable>
      )}

      <View style={styles.sessionActions}>
        <Pressable accessibilityRole="button" onPress={() => setRenaming(true)}>
          <Text style={styles.sessionActionText}>Rename</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDelete}>
          <Text style={[styles.sessionActionText, styles.deleteActionText]}>Delete</Text>
        </Pressable>
      </View>
    </View>
  );
}

function NebulaEmptyState({ error }: { error: string }) {
  return (
    <View style={styles.emptyState}>
      <AppIconImage
        accessibilityLabel="Nebula"
        size={150}
        source={vnocImages.nebulaHead}
        style={styles.emptyNebula}
      />
      <Text style={styles.emptyTitle}>vNOC Smart AI Assistant</Text>
      {error ? <Text style={styles.emptyError}>{error}</Text> : null}
    </View>
  );
}

function NebulaMessageList({
  messages,
  sessionTitle,
}: {
  messages: NebulaMessage[];
  sessionTitle: string;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const latestMessageMarker = messages
    .map((message) => `${message.id}:${message.status}:${message.notification ?? message.content.length}`)
    .join('|');

  useEffect(() => {
    const timeout = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timeout);
  }, [latestMessageMarker]);

  return (
    <ScrollView
      contentContainerStyle={styles.thread}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      ref={scrollRef}
      showsVerticalScrollIndicator={false}>
      <Text style={styles.todayPill}>Today - {sessionTitle}</Text>
      {messages.map((message) => (
        <View
          key={message.id}
          style={[styles.messageRow, message.role === 'user' ? styles.userRow : styles.assistantRow]}>
          <View style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.assistantBubble]}>
            {message.status === 'processing' ? (
              <View style={styles.processingBox}>
                <Text style={styles.processingDots}>...</Text>
                <AnimatedProcessingNotification
                  notification={message.notification ?? 'Nebula is processing your request.'}
                />
              </View>
            ) : (
              <NebulaMessageContent content={message.content} isUser={message.role === 'user'} />
            )}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function AnimatedProcessingNotification({ notification }: { notification: string }) {
  const previousNotification = useRef(notification);
  const [leavingNotification, setLeavingNotification] = useState('');
  const transition = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (previousNotification.current === notification) {
      return;
    }

    setLeavingNotification(previousNotification.current);
    previousNotification.current = notification;
    transition.setValue(0);
    Animated.timing(transition, {
      duration: 220,
      toValue: 1,
      useNativeDriver: true,
    }).start(() => setLeavingNotification(''));
  }, [notification, transition]);

  return (
    <View style={styles.processingNotificationFrame}>
      {leavingNotification ? (
        <Animated.Text
          style={[
            styles.processingText,
            styles.processingTextLeaving,
            {
              opacity: transition.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 0],
              }),
              transform: [
                {
                  translateY: transition.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -12],
                  }),
                },
              ],
            },
          ]}>
          {leavingNotification}
        </Animated.Text>
      ) : null}
      <Animated.Text
        style={[
          styles.processingText,
          {
            opacity: transition,
            transform: [
              {
                translateY: transition.interpolate({
                  inputRange: [0, 1],
                  outputRange: [12, 0],
                }),
              },
            ],
          },
        ]}>
        {notification}
      </Animated.Text>
    </View>
  );
}

function getConnectionLabel(connectionState: NebulaConnectionState) {
  if (connectionState === 'connected') {
    return 'vNOC Smart AI Assistant';
  }

  if (connectionState === 'connecting') {
    return 'Connecting to Nebula';
  }

  return 'Nebula disconnected';
}

function NebulaQuickPrompts({
  disabled,
  onSelectPrompt,
  prompts,
}: {
  disabled: boolean;
  onSelectPrompt: (prompt: string) => void;
  prompts: string[];
}) {
  return (
    <View style={styles.quickPromptWrap}>
      <ScrollView
        contentContainerStyle={styles.quickPrompts}
        horizontal
        showsHorizontalScrollIndicator={false}>
        {prompts.map((prompt) => (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            key={prompt}
            onPress={() => onSelectPrompt(prompt)}
            style={[styles.quickPromptChip, disabled && styles.quickPromptChipDisabled]}>
            <Text numberOfLines={1} style={styles.quickPromptText}>
              {prompt}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function NebulaComposer({
  disabled,
  input,
  onChangeInput,
  onSend,
}: {
  disabled: boolean;
  input: string;
  onChangeInput: (value: string) => void;
  onSend: () => void;
}) {
  return (
    <View style={styles.composerWrap}>
      <View style={styles.composerBox}>
        <TextInput
          autoCapitalize="sentences"
          editable={!disabled}
          onChangeText={onChangeInput}
          onSubmitEditing={onSend}
          placeholder="Type a message"
          placeholderTextColor="#9da8ba"
          returnKeyType="send"
          style={[styles.input, disabled && styles.inputDisabled]}
          value={input}
        />
        <Pressable
          accessibilityLabel="Send message"
          accessibilityRole="button"
          disabled={disabled || !input.trim()}
          onPress={onSend}
          style={[styles.sendButton, (disabled || !input.trim()) && styles.sendButtonDisabled]}>
          <AppIconImage accessibilityLabel="Send" size={19} source={vnocImages.arrowUp} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingBottom: Spacing.three,
    paddingHorizontal: 0,
  },
  screenMotion: {
    flex: 1,
  },
  keyboard: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: Spacing.three,
    minHeight: 58,
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  iconButton: {
    alignItems: 'center',
    backgroundColor: '#f1f4f8',
    borderRadius: Radius.pill,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
  },
  title: {
    color: '#616b79',
    fontSize: 20,
    fontWeight: '900',
  },
  onlineDot: {
    borderRadius: Radius.pill,
    height: 9,
    width: 9,
  },
  onlineDotConnected: {
    backgroundColor: palette.success,
  },
  onlineDotDisconnected: {
    backgroundColor: palette.danger,
  },
  subtitle: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  chatBody: {
    flex: 1,
    minHeight: 0,
  },
  menuLayer: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 100,
  },
  menuOverlay: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.44)',
  },
  sideMenu: {
    backgroundColor: palette.surface,
    borderRightColor: palette.border,
    borderRightWidth: 1,
    bottom: 0,
    gap: Spacing.three,
    left: 0,
    paddingBottom: Spacing.five,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.five,
    position: 'absolute',
    top: 0,
    ...Shadow.floating,
  },
  sideMenuHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sideMenuTitle: {
    color: palette.ink,
    fontSize: 18,
    fontWeight: '900',
  },
  smallIconButton: {
    alignItems: 'center',
    backgroundColor: '#f1f4f8',
    borderRadius: Radius.pill,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  newChatButton: {
    alignItems: 'center',
    backgroundColor: palette.brandLight,
    borderRadius: Radius.md,
    minHeight: 42,
    justifyContent: 'center',
  },
  newChatText: {
    color: palette.brand,
    fontSize: 13,
    fontWeight: '900',
  },
  sessionList: {
    gap: Spacing.two,
    paddingBottom: Spacing.four,
  },
  sessionItem: {
    borderColor: palette.border,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  menuErrorBox: {
    backgroundColor: '#fff3f3',
    borderColor: '#ffd4d4',
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.three,
  },
  menuErrorTitle: {
    color: palette.danger,
    fontSize: 13,
    fontWeight: '900',
  },
  menuErrorText: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: Spacing.one,
  },
  menuHint: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  sessionItemTitle: {
    color: palette.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  sessionItemTime: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: Spacing.one,
  },
  sessionActions: {
    flexDirection: 'row',
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  sessionActionText: {
    color: palette.brand,
    fontSize: 11,
    fontWeight: '900',
  },
  deleteActionText: {
    color: palette.danger,
  },
  renameInput: {
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
    color: palette.ink,
    fontSize: 13,
    fontWeight: '800',
    minHeight: 32,
  },
  emptyState: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingBottom: Spacing.eight,
  },
  emptyNebula: {
    opacity: 0.18,
  },
  emptyTitle: {
    color: palette.textMuted,
    fontSize: 16,
    fontWeight: '800',
    marginTop: Spacing.four,
  },
  emptyError: {
    color: palette.danger,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: Spacing.three,
    maxWidth: 280,
    textAlign: 'center',
  },
  thread: {
    flexGrow: 1,
    gap: Spacing.three,
    paddingBottom: Spacing.four,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  todayPill: {
    alignSelf: 'center',
    backgroundColor: '#eef2f8',
    borderRadius: Radius.pill,
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  messageRow: {
    flexDirection: 'row',
  },
  assistantRow: {
    alignSelf: 'flex-start',
  },
  userRow: {
    alignSelf: 'flex-end',
  },
  bubble: {
    borderRadius: Radius.lg,
    maxWidth: '84%',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  assistantBubble: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
  },
  userBubble: {
    backgroundColor: palette.brand,
  },
  processingBox: {
    gap: Spacing.one,
    minWidth: 180,
  },
  processingDots: {
    color: palette.brand,
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 18,
  },
  processingText: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  processingNotificationFrame: {
    minHeight: 36,
    overflow: 'hidden',
  },
  processingTextLeaving: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  quickPromptWrap: {
    maxHeight: 38,
    minHeight: 38,
    paddingHorizontal: Spacing.four,
  },
  quickPrompts: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingRight: Spacing.four,
  },
  quickPromptChip: {
    backgroundColor: '#f1f4f8',
    borderColor: palette.border,
    borderRadius: Radius.pill,
    borderWidth: 1,
    maxWidth: 180,
    minHeight: 30,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
  },
  quickPromptChipDisabled: {
    opacity: 0.55,
  },
  quickPromptText: {
    color: '#6f7887',
    fontSize: 11,
    fontWeight: '800',
  },
  composerWrap: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  composerBox: {
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 52,
    paddingLeft: Spacing.four,
    paddingRight: Spacing.two,
    width: '100%',
  },
  input: {
    color: palette.ink,
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    minWidth: 0,
    paddingRight: Spacing.two,
  },
  inputDisabled: {
    color: palette.textMuted,
  },
  sendButton: {
    alignItems: 'center',
    backgroundColor: '#edf0f4',
    borderRadius: Radius.pill,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
});
