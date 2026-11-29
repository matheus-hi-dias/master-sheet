import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Alert,
} from 'react-native';
import { GemLogo } from '@master-sheet/ui/gem-logo';
import { Input } from '../components/Input';
import { Button } from '@master-sheet/ui/button';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Swords, Scroll } from 'lucide-react-native';
import { useMutation } from '@tanstack/react-query';
import {
  passwordMessageKey,
  passwordPolicySchema,
  type AuthSessionResponse,
} from '@master-sheet/contracts';
import { translate } from '@/lib/i18n/pt-BR';
import { api, getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { colors } from '@/lib/colors';

export default function Login() {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    name?: string;
  }>({});
  const [apiError, setApiError] = useState<string | null>(null);

  const { login } = useAuth();
  const passwordRef = useRef<TextInput>(null);

  const loginMutation = useMutation<AuthSessionResponse, Error, void>({
    mutationFn: async () => {
      const response = await api.post<AuthSessionResponse>('/auth/login', {
        email,
        password,
      });
      return response.data;
    },
    onSuccess: async (data) => {
      if (data?.access_token) {
        await login(data.access_token);
      }
    },
    onError: (error) => {
      setApiError(
        getApiErrorMessage(
          error,
          'Verifique suas credenciais e tente novamente.',
        ),
      );
    },
  });

  const registerMutation = useMutation<unknown, Error, void>({
    mutationFn: async () => {
      const response = await api.post('/auth/register', {
        name,
        email,
        password,
      });
      return response.data;
    },
    onSuccess: async () => {
      setTab('login');
      setApiError(null);
      Alert.alert('Conta criada!', 'Você já pode entrar na plataforma.');
    },
    onError: (error) => {
      setApiError(
        getApiErrorMessage(
          error,
          'Não foi possível criar a conta. Tente novamente.',
        ),
      );
    },
  });

  const handleSubmit = () => {
    setErrors({});
    setApiError(null);
    const newErrors: { email?: string; password?: string; name?: string } = {};

    if (!email.trim()) {
      newErrors.email = 'E-mail é obrigatório';
    }

    if (tab === 'register') {
      if (!name.trim()) {
        newErrors.name = 'Nome é obrigatório';
      }

      const passwordCheck = passwordPolicySchema.safeParse(password);
      if (!passwordCheck.success) {
        const firstIssue = passwordCheck.error.issues[0];
        newErrors.password = firstIssue
          ? translate(firstIssue.message)
          : translate(passwordMessageKey('MIN_LENGTH'));
      }
    } else if (!password) {
      newErrors.password = 'Senha é obrigatória';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    if (tab === 'login') {
      loginMutation.mutate();
    } else {
      registerMutation.mutate();
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-bg-app">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            padding: 24,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="w-full max-w-sm self-center bg-bg-card border border-border border-t-4 border-t-gold rounded-xl px-8 py-10">
            {/* Header */}
            <View className="items-center mb-8">
              <GemLogo size={48} />
              <Text className="font-display font-black text-2xl text-gold tracking-widest mt-3">
                Master-Sheet
              </Text>
              <Text className="text-[10px] text-text-muted tracking-[4px] uppercase mt-1 text-center">
                Sua plataforma de fichas de RPG
              </Text>
            </View>

            {/* Tabs Selector */}
            <View className="flex-row rounded-card overflow-hidden border border-border mb-7">
              {['login', 'register'].map((t) => (
                <Pressable
                  key={t}
                  onPress={() => {
                    setTab(t as 'login' | 'register');
                    setErrors({});
                    setApiError(null);
                  }}
                  className={`flex-1 py-3 items-center ${tab === t ? 'bg-gold' : 'bg-transparent'}`}
                >
                  <Text
                    className={`text-[11px] font-bold uppercase tracking-widest ${tab === t ? 'text-on-gold' : 'text-text-muted'}`}
                  >
                    {t === 'login' ? 'Entrar' : 'Cadastrar'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Form */}
            <View className="gap-1">
              {tab === 'register' && (
                <Input
                  label="Nome"
                  placeholder="Seu nome de aventureiro"
                  value={name}
                  onChangeText={(val) => {
                    setName(val);
                    setApiError(null);
                  }}
                  returnKeyType="next"
                  error={errors.name}
                />
              )}
              <Input
                label="E-mail"
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="joao@email.com"
                value={email}
                onChangeText={(val) => {
                  setEmail(val);
                  setApiError(null);
                }}
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                error={errors.email}
              />
              <Input
                ref={passwordRef}
                label="Senha"
                secureTextEntry
                placeholder="••••••••"
                value={password}
                onChangeText={(val) => {
                  setPassword(val);
                  setApiError(null);
                }}
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
                error={errors.password}
              />
            </View>

            {apiError && (
              <View className="bg-danger/10 border border-danger/30 rounded p-2.5 mt-1 mb-2">
                <Text className="text-danger text-xs text-center font-bold">
                  {apiError}
                </Text>
              </View>
            )}

            <Button
              variant="gold"
              size="lg"
              className="w-full mt-4 flex-row items-center justify-center gap-2"
              onPress={handleSubmit}
              disabled={loginMutation.isPending || registerMutation.isPending}
            >
              {loginMutation.isPending || registerMutation.isPending ? (
                'Carregando...'
              ) : tab === 'login' ? (
                <View className="flex-row items-center justify-center gap-2">
                  <Swords size={16} color={colors.onGold} />
                  <Text className="text-[13px] text-on-gold font-body font-bold uppercase tracking-widest">
                    Entrar na Plataforma
                  </Text>
                </View>
              ) : (
                <View className="flex-row items-center justify-center gap-2">
                  <Scroll size={16} color={colors.onGold} />
                  <Text className="text-[13px] text-on-gold font-body font-bold uppercase tracking-widest">
                    Criar Conta
                  </Text>
                </View>
              )}
            </Button>

            <Text className="text-center text-[10px] text-text-muted mt-6 leading-4">
              Ao entrar, você concorda com os{'\n'}
              <Text className="text-gold font-bold">Termos de Aventura ✦</Text>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
