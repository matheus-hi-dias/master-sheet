import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatApiErrorMessage } from '@master-sheet/api-client';
import { issueMessageKey } from '@master-sheet/contracts';
import { Button } from '@master-sheet/ui/button';
import { apiClient } from '@/lib/apiClient';
import { colors } from '@/lib/colors';
import { translate } from '@/lib/i18n/pt-BR';

export default function VerifyEmailScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (token) {
      handleVerification();
    } else {
      setError('Token de verificação ausente.');
      setLoading(false);
    }
  }, [token]);

  const handleVerification = async () => {
    try {
      await apiClient.auth.verifyEmail({ token });
      setSuccess(true);
    } catch (err) {
      setError(
        formatApiErrorMessage(err, {
          fallback: 'Falha na verificação do e-mail.',
          translateCode: (code) => translate(issueMessageKey(code)),
        }),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className="flex-1 items-center justify-center bg-bg-app p-6">
      <View className="w-full max-w-sm rounded-lg border border-border bg-bg-card p-8 items-center">
        <Text className="text-2xl font-bold text-text-main mb-4">
          Verificando...
        </Text>

        {loading ? (
          <>
            <ActivityIndicator size="large" color={colors.gold} />
            <Text className="text-text-muted mt-4">Aguarde um momento</Text>
          </>
        ) : success ? (
          <>
            <Text className="text-text-main text-center mb-6">
              E-mail verificado com sucesso!
            </Text>
            <Button onPress={() => router.replace('/login')} variant="gold">
              Continuar para Login
            </Button>
          </>
        ) : (
          <>
            <Text className="text-red-500 text-center mb-6">{error}</Text>
            <Button onPress={() => router.replace('/login')} variant="outline">
              Voltar
            </Button>
          </>
        )}
      </View>
    </View>
  );
}
