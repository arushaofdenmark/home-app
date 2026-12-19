import type { Base } from './types';

export interface Home extends Base {
  name: string; kind: string | null; address: string | null;
  purchased_on: string | null; purchase_price: number | null; sold_on: string | null;
  year_built: number | null; square_feet: number | null; roof_replaced_on: string | null; deck_size: string | null;
  budget: number | null; annual_budget: number | null;
  zillow_url: string | null; storage_url: string | null; mortgagee: string | null; notes: string | null;
  photo_path: string | null; position: number;
}
export type ProjectStatus = 'idea' | 'planned' | 'next' | 'in_progress' | 'done' | 'cancelled';
export interface HomeProject extends Base {
  home_id: string | null; name: string; area: string | null; category: string | null;
  status: ProjectStatus; priority: number | null; budget: number | null; final_cost: number | null;
  payment_pending: boolean; diy: boolean; started_on: string | null; completed_on: string | null;
  vendor_id: string | null; receipt_url: string | null; notes: string | null;
}
export interface Quote extends Base {
  vendor_id: string | null; project_ids: string[]; amount: number | null; quoted_on: string | null;
  kind: string | null; accepted: boolean; archived: boolean; notes: string | null;
}
export interface Vendor extends Base {
  name: string; category_ids: string[]; phone: string | null; email: string | null; website: string | null; address: string | null;
  account_info: string | null; rate: number | null; rate_unit: string | null; insured: boolean | null; referred_by: string | null;
  rating: number | null; notes: string | null; archived: boolean;
}
export interface VendorContact extends Base { vendor_id: string; name: string; role: string | null; phone: string | null; email: string | null; is_primary: boolean; notes: string | null }
export interface VendorCategory extends Base { name: string; domain: string; position: number }
export interface HomeItem extends Base {
  kind: 'product' | 'idea' | 'resource' | 'document'; home_id: string | null; project_id: string | null; name: string;
  category: string | null; source: string | null; price: number | null; url: string | null; status: string | null; notes: string | null;
}
export interface Attachment extends Base {
  owner_table: string; owner_id: string; role: string; storage_path: string; thumb_path: string | null;
  filename: string | null; mime: string | null; size: number | null; width: number | null; height: number | null; position: number;
}
export interface HomeRows {
  homes: Home; home_projects: HomeProject; quotes: Quote; vendors: Vendor; vendor_contacts: VendorContact;
  vendor_categories: VendorCategory; home_items: HomeItem; attachments: Attachment;
}
export const HOME_TABLES: (keyof HomeRows)[] = ['vendor_categories', 'vendors', 'vendor_contacts', 'homes', 'home_projects', 'quotes', 'home_items', 'attachments'];
