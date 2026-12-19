export interface Base { id: string; household_id: string; created_at: string; updated_at: string; deleted_at: string | null }
export interface Recipe extends Base {
  name: string; ingredients_md: string | null; instructions_md: string | null; comments: string | null;
  youtube_url: string | null; source_url: string | null; made_it: boolean; has_recipe: boolean; starred?: boolean;
  category: string | null; cuisine: string | null; course: string | null; meal_type: string | null;
  tags: string[]; sources: string[]; airtable_id: string | null;
}
export interface Photo extends Base { recipe_id: string; storage_path: string; thumb_path: string | null; width: number | null; height: number | null; position: number }
export interface Link extends Base { recipe_id: string; name: string | null; url: string | null; type: string | null }
export interface Event extends Base { name: string; date: string | null }
export interface EventItem extends Base {
  event_id: string; recipe_id: string | null; title: string | null; type: string | null; person: string | null; status: string | null;
  oven: string | null; oven_round: string | null; start_at: string | null; cooking_dish: string | null; serving_dish: string | null;
  pre_prepared: string | null; optional: boolean; archived: boolean; recipe_url: string | null; comments: string | null; position: number;
}
import type { HomeRows } from './homeTypes';
export type TableName = 'recipes' | 'recipe_photos' | 'recipe_links' | 'events' | 'event_items' | keyof HomeRows;
export interface Rows extends HomeRows { recipes: Recipe; recipe_photos: Photo; recipe_links: Link; events: Event; event_items: EventItem }
