import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteLocation,
  deleteReview,
  fetchCategories,
  fetchLocationById,
  fetchLocations,
  fetchNearbyLocations,
  fetchRecommendations,
  fetchReviewsByUser,
  fetchReviewsForLocation,
  fetchSavedLocations,
  fetchSpotWeather,
  submitReview,
  upvoteLocation,
  verifyLocation,
} from '../utils/storage';

export const useLocations = (params = {}, options = {}) =>
  useQuery({
    queryKey: ['locations', params],
    queryFn: () => fetchLocations(params),
    ...options,
  });

export const useLocation = (id, options = {}) =>
  useQuery({
    queryKey: ['location', id],
    queryFn: () => fetchLocationById(id),
    enabled: Boolean(id),
    ...options,
  });

export const useNearbyLocations = (id, { maxKm = 80, limit = 3 } = {}, options = {}) =>
  useQuery({
    queryKey: ['location-nearby', id, maxKm, limit],
    queryFn: () => fetchNearbyLocations(id, { maxKm, limit }),
    enabled: Boolean(id),
    ...options,
  });

export const useCategories = (options = {}) =>
  useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
    staleTime: 5 * 60 * 1000,
    ...options,
  });

export const useRecommendations = (preferences, weather, options = {}) =>
  useQuery({
    queryKey: ['recommendations', preferences, weather],
    queryFn: () => fetchRecommendations(preferences, weather),
    enabled: Boolean(preferences && weather),
    ...options,
  });

export const useLocationReviews = (locationId, options = {}) =>
  useQuery({
    queryKey: ['reviews', 'location', locationId],
    queryFn: () => fetchReviewsForLocation(locationId),
    enabled: Boolean(locationId),
    ...options,
  });

export const useUserReviews = (userId, options = {}) =>
  useQuery({
    queryKey: ['reviews', 'user', userId],
    queryFn: () => fetchReviewsByUser(userId),
    enabled: Boolean(userId),
    ...options,
  });

export const useSavedLocations = (enabled = true, options = {}) =>
  useQuery({
    queryKey: ['saved-locations'],
    queryFn: fetchSavedLocations,
    enabled,
    ...options,
  });

export const useSpotWeather = (lat, lng, options = {}) =>
  useQuery({
    queryKey: ['spot-weather', Number(lat)?.toFixed?.(2), Number(lng)?.toFixed?.(2)],
    queryFn: () => fetchSpotWeather(lat, lng),
    enabled: Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)),
    staleTime: 10 * 60 * 1000,
    ...options,
  });

export const useUpvoteMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (locationId) => upvoteLocation(locationId),
    onMutate: async (locationId) => {
      await queryClient.cancelQueries({ queryKey: ['locations'] });
      await queryClient.cancelQueries({ queryKey: ['location', locationId] });

      const previousDetail = queryClient.getQueryData(['location', locationId]);

      const toggleItem = (loc) => {
        if (!loc || (loc.id !== locationId && loc._id !== locationId)) return loc;
        const nextHasUpvoted = !loc.hasUpvoted;
        return {
          ...loc,
          hasUpvoted: nextHasUpvoted,
          upvotes: Math.max(0, (loc.upvotes || 0) + (nextHasUpvoted ? 1 : -1)),
        };
      };

      queryClient.setQueriesData({ queryKey: ['locations'] }, (old) =>
        Array.isArray(old) ? old.map(toggleItem) : old
      );
      if (previousDetail) {
        queryClient.setQueryData(['location', locationId], toggleItem(previousDetail));
      }

      return { previousDetail };
    },
    onError: (_err, locationId, context) => {
      if (context?.previousDetail) {
        queryClient.setQueryData(['location', locationId], context.previousDetail);
      }
      queryClient.invalidateQueries({ queryKey: ['locations'] });
    },
    onSettled: (updated, _err, locationId) => {
      if (updated) {
        queryClient.setQueryData(['location', locationId], updated);
      }
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    },
  });
};

export const useVerifyMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ locationId, status = 'verified' }) => verifyLocation(locationId, status),
    onSuccess: (updated, { locationId }) => {
      if (updated) queryClient.setQueryData(['location', locationId], updated);
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    },
  });
};

export const useDeleteLocationMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (locationId) => deleteLocation(locationId),
    onSuccess: (_res, locationId) => {
      queryClient.removeQueries({ queryKey: ['location', locationId] });
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['saved-locations'] });
    },
  });
};

export const useReviewMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => submitReview(payload),
    onSuccess: (_data, { location }) => {
      queryClient.invalidateQueries({ queryKey: ['reviews', 'location', location] });
      queryClient.invalidateQueries({ queryKey: ['location', location] });
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['reviews', 'user'] });
    },
  });
};

export const useDeleteReviewMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reviewId }) => deleteReview(reviewId),
    onSuccess: (_data, { locationId }) => {
      if (locationId) {
        queryClient.invalidateQueries({ queryKey: ['reviews', 'location', locationId] });
        queryClient.invalidateQueries({ queryKey: ['location', locationId] });
      }
      queryClient.invalidateQueries({ queryKey: ['reviews'] });
      queryClient.invalidateQueries({ queryKey: ['locations'] });
    },
  });
};
