'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import type { PropertyDTO } from '@/lib/schemas';
import { useAuth } from './useAuth';

export function useFavorites() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['favorites', user?.id ?? 'guest'],
    queryFn: () => apiFetch<{ data: PropertyDTO[] }>('/favorites'),
    enabled: Boolean(user),
  });

  const addMutation = useMutation({
    mutationFn: (propertyId: string) =>
      apiFetch('/favorites', { method: 'POST', body: { propertyId } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['favorites'] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (propertyId: string) =>
      apiFetch(`/favorites/${propertyId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['favorites'] });
    },
  });

  const favoriteIds = new Set((query.data?.data ?? []).map((p) => p.id));

  return {
    favorites: query.data?.data ?? [],
    favoriteIds,
    isLoading: query.isLoading,
    isError: query.isError,
    retry: query.refetch,
    toggleFavorite: (propertyId: string) => {
      if (!user) return;
      if (favoriteIds.has(propertyId)) {
        removeMutation.mutate(propertyId);
      } else {
        addMutation.mutate(propertyId);
      }
    },
    isMutating: addMutation.isPending || removeMutation.isPending,
  };
}
