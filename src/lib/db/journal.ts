import type { SupabaseClient } from '@supabase/supabase-js';
import { computeAdherenceScore } from '@/lib/trading';
import type {
  Profile,
  SaveTradeInput,
  Strategy,
  Trade,
  UpdateProfileInput,
  UpsertStrategyInput,
} from '@/types/journal';

export async function fetchProfile(
  supabase: SupabaseClient,
  userId: string
): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return (data as Profile | null) ?? null;
}

export async function updateProfile(
  supabase: SupabaseClient,
  userId: string,
  input: UpdateProfileInput
): Promise<Profile> {
  const payload: Record<string, unknown> = {
    id: userId,
    display_name: input.display_name,
    default_currency: input.default_currency,
    updated_at: new Date().toISOString(),
  };

  if (input.avatar_url !== undefined) {
    payload.avatar_url = input.avatar_url;
  }

  const { data, error } = await supabase
    .from('profiles')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Profile;
}

export async function uploadAvatar(
  supabase: SupabaseClient,
  userId: string,
  file: File,
  ext: string,
  profileFallback: Pick<UpdateProfileInput, 'display_name' | 'default_currency'>
): Promise<{ publicUrl: string; profile: Profile }> {
  const objectPath = `${userId}/avatar-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(objectPath, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from('avatars').getPublicUrl(objectPath);

  const profile = await updateProfile(supabase, userId, {
    display_name: profileFallback.display_name,
    default_currency: profileFallback.default_currency,
    avatar_url: publicUrl,
  });

  return { publicUrl, profile };
}

export async function fetchStrategies(
  supabase: SupabaseClient,
  userId: string
): Promise<Strategy[]> {
  const { data, error } = await supabase
    .from('strategies')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data as Strategy[] | null) ?? [];
}

export async function createStrategy(
  supabase: SupabaseClient,
  userId: string,
  input: UpsertStrategyInput
): Promise<Strategy> {
  const { data, error } = await supabase
    .from('strategies')
    .insert({
      user_id: userId,
      name: input.name,
      description: input.description,
      is_active: input.is_active,
      rules: input.rules,
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Strategy;
}

export async function updateStrategy(
  supabase: SupabaseClient,
  userId: string,
  strategyId: string,
  input: UpsertStrategyInput
): Promise<Strategy> {
  const { data, error } = await supabase
    .from('strategies')
    .update({
      name: input.name,
      description: input.description,
      is_active: input.is_active,
      rules: input.rules,
      updated_at: new Date().toISOString(),
    })
    .eq('id', strategyId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Strategy;
}

export async function deleteStrategy(
  supabase: SupabaseClient,
  userId: string,
  strategyId: string
): Promise<void> {
  const { error } = await supabase
    .from('strategies')
    .delete()
    .eq('id', strategyId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchTrades(
  supabase: SupabaseClient,
  userId: string
): Promise<Trade[]> {
  const { data, error } = await supabase
    .from('trades')
    .select('*')
    .eq('user_id', userId)
    .order('traded_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data as Trade[] | null) ?? [];
}

export async function createTrade(
  supabase: SupabaseClient,
  userId: string,
  input: SaveTradeInput
): Promise<Trade> {
  const adherenceScore = computeAdherenceScore(input.rule_audit);

  const { data, error } = await supabase
    .from('trades')
    .insert({
      user_id: userId,
      strategy_id: input.strategy_id,
      strategy_name_snapshot: input.strategy_name_snapshot,
      symbol: input.symbol,
      direction: input.direction,
      entry_price: input.entry_price,
      exit_price: input.exit_price,
      position_size: input.position_size,
      pnl_amount: input.pnl_amount,
      result: input.result,
      rule_audit: input.rule_audit,
      adherence_score: adherenceScore,
      notes: input.notes,
      traded_at: input.traded_at,
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Trade;
}

export async function updateTrade(
  supabase: SupabaseClient,
  userId: string,
  tradeId: string,
  input: SaveTradeInput
): Promise<Trade> {
  const adherenceScore = computeAdherenceScore(input.rule_audit);

  const { data, error } = await supabase
    .from('trades')
    .update({
      strategy_id: input.strategy_id,
      strategy_name_snapshot: input.strategy_name_snapshot,
      symbol: input.symbol,
      direction: input.direction,
      entry_price: input.entry_price,
      exit_price: input.exit_price,
      position_size: input.position_size,
      pnl_amount: input.pnl_amount,
      result: input.result,
      rule_audit: input.rule_audit,
      adherence_score: adherenceScore,
      notes: input.notes,
      traded_at: input.traded_at,
    })
    .eq('id', tradeId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Trade;
}

export async function deleteTrade(
  supabase: SupabaseClient,
  userId: string,
  tradeId: string
): Promise<void> {
  const { error } = await supabase
    .from('trades')
    .delete()
    .eq('id', tradeId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function clearUserJournalData(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const { error: tradesError } = await supabase
    .from('trades')
    .delete()
    .eq('user_id', userId);

  if (tradesError) {
    throw new Error(tradesError.message);
  }

  const { error: strategiesError } = await supabase
    .from('strategies')
    .delete()
    .eq('user_id', userId);

  if (strategiesError) {
    throw new Error(strategiesError.message);
  }

  const { data: avatarFiles, error: listError } = await supabase.storage
    .from('avatars')
    .list(userId, { limit: 100 });

  if (listError) {
    throw new Error(listError.message);
  }

  const objectPaths = (avatarFiles ?? [])
    .filter((file) => Boolean(file.name) && file.name !== '.emptyFolderPlaceholder')
    .map((file) => `${userId}/${file.name}`);

  if (objectPaths.length > 0) {
    const { error: removeError } = await supabase.storage
      .from('avatars')
      .remove(objectPaths);

    if (removeError) {
      throw new Error(removeError.message);
    }
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      avatar_url: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  if (profileError) {
    throw new Error(profileError.message);
  }
}
