import { db } from '../db/index.server';
import { settings } from '$sailor/generated/schema';
import { eq, ne } from 'drizzle-orm';
import type { InferSelectModel } from 'drizzle-orm';

export type SystemSetting = InferSelectModel<typeof settings>;

export class SystemSettingsService {
  /**
   * Get a setting by key
   */
  static async getSetting(key: string): Promise<string | null> {
    const result = await db.select().from(settings).where(eq(settings.key, key)).limit(1);

    return result[0]?.value || null;
  }

  /**
   * Check if user registrations are enabled
   */
  static async isRegistrationEnabled(): Promise<boolean> {
    const setting = await this.getSetting('auth.allow_registration');
    // Closed until an admin turns it on; the first account signs up regardless
    return setting ? JSON.parse(setting) : false;
  }

  /**
   * Enable or disable user registrations
   */
  static async setRegistrationEnabled(enabled: boolean): Promise<void> {
    await this.setSetting(
      'auth.allow_registration',
      JSON.stringify(enabled),
      'authentication',
      'Allow new user registrations'
    );
  }

  /**
   * Get a setting by key and parse as JSON
   */
  static async getSettingJSON<T = any>(key: string): Promise<T | null> {
    const value = await this.getSetting(key);
    if (!value) return null;

    try {
      return JSON.parse(value);
    } catch (error) {
      console.error(`Failed to parse setting ${key} as JSON:`, error);
      return null;
    }
  }

  /** Store a value changed in the admin. */
  static async setSetting(
    key: string,
    value: any,
    category: string,
    description?: string
  ): Promise<void> {
    const jsonValue = typeof value === 'string' ? value : JSON.stringify(value);

    await db
      .insert(settings)
      .values({
        key,
        value: jsonValue,
        category,
        description,
        source: 'user'
      })
      .onConflictDoUpdate({
        target: settings.key,
        set: {
          value: jsonValue,
          category,
          description,
          source: 'user',
          updated_at: new Date()
        }
      });
  }

  /**
   * Get all settings
   */
  static async getAllSettings(): Promise<SystemSetting[]> {
    try {
      return await db.select().from(settings);
    } catch (error) {
      // During prerendering, database might not be available
      console.warn('Could not load settings from database during prerender:', error);
      return [];
    }
  }

  /**
   * Delete a setting
   */
  static async deleteSetting(key: string): Promise<void> {
    await db.delete(settings).where(eq(settings.key, key));
  }

  /**
   * Remove rows copied from templates/settings.ts or the environment by
   * earlier versions. Those values are now read where they live, and a stale
   * copy would override them. Runs at startup; a no-op once they are gone.
   */
  static async dropCopiedSettings(): Promise<void> {
    await db.delete(settings).where(ne(settings.source, 'user'));
  }
}
