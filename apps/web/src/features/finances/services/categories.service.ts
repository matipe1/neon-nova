import { panelRequest, railwayPanel } from '@/lib/panelApi'
import { supabase } from '../../../lib/supabase';
import type { Category } from '../types';
export const getCategories = async (): Promise<Category[]> => {
    if (railwayPanel) return panelRequest<Category[]>('/finance/categories')
    const { data, error } = await supabase.from('categories').select('*');
    if (error) throw error;
    return data;
};