import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  View,
  type FlatListProps,
} from 'react-native';
import { ErrorRetryView } from './ErrorRetryView';
import { colors } from '@/lib/colors';

export interface InfiniteListQueryState {
  isLoading: boolean;
  isError: boolean;
  isRefetching: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  refetch: () => unknown;
  fetchNextPage: () => unknown;
}

export function getNextPaginatedPageParam(lastPage: {
  meta: { page: number; totalPages: number };
}) {
  return lastPage.meta.page < lastPage.meta.totalPages
    ? lastPage.meta.page + 1
    : undefined;
}

interface InfiniteFlatListProps<T> extends Omit<
  FlatListProps<T>,
  | 'refreshControl'
  | 'onEndReached'
  | 'onEndReachedThreshold'
  | 'ListFooterComponent'
> {
  query: InfiniteListQueryState;
  errorTitle: string;
  errorMessage: string;
}

export function InfiniteFlatList<T>({
  query,
  errorTitle,
  errorMessage,
  contentContainerStyle,
  ...rest
}: InfiniteFlatListProps<T>) {
  if (query.isLoading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color={colors.gold} />
      </View>
    );
  }

  if (query.isError) {
    return (
      <ErrorRetryView
        title={errorTitle}
        message={errorMessage}
        refreshing={query.isRefetching}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }

  return (
    <FlatList
      {...rest}
      contentContainerStyle={
        contentContainerStyle ?? { padding: 16, flexGrow: 1 }
      }
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => {
            void query.refetch();
          }}
          tintColor={colors.gold}
          colors={[colors.gold]}
        />
      }
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) {
          void query.fetchNextPage();
        }
      }}
      onEndReachedThreshold={0.4}
      ListFooterComponent={
        query.isFetchingNextPage ? (
          <View className="py-4 items-center">
            <ActivityIndicator size="small" color={colors.gold} />
          </View>
        ) : undefined
      }
    />
  );
}
