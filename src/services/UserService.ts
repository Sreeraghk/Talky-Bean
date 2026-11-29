import { UserProfile } from "../types";
import { AiService } from "./AiService";
import { CloudStatsService } from "./CloudStatsService";

export class UserService {
  private static STORAGE_KEY = 'user_profile';

  static getProfile(): UserProfile | null {
    const saved = localStorage.getItem('langeasy_user_profile'); // Legacy fallback
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        this.saveProfile(parsed);
        localStorage.removeItem('langeasy_user_profile');
        return parsed;
      } catch (e) {}
    }

    const current = localStorage.getItem('langeasy_user_profile_v2');
    if (current) return JSON.parse(current);
    return null;
  }

  static saveProfile(profile: UserProfile, options?: { skipRemoteSync?: boolean }) {
    localStorage.setItem('langeasy_user_profile_v2', JSON.stringify(profile));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('user_profile_updated', { detail: profile }));
    }
    if (!options?.skipRemoteSync) {
      CloudStatsService.syncProfile(profile);
    }
  }

  /**
   * Resolves the user's top-priority personal learning goals.
   * Checks local profile first, and hydrates from the top-level database if local goals are empty.
   */
  static async resolvePersonalGoals(): Promise<{ goals: string; aiAssessment?: string }> {
    const localProfile = this.getProfile();
    const localGoals = (localProfile?.goals || '').trim();
    if (localGoals) {
      return {
        goals: localGoals,
        aiAssessment: localProfile?.aiAssessment
      };
    }

    try {
      const remoteGoals = await CloudStatsService.getPersonalLearningGoals();
      if (remoteGoals?.goals) {
        const mergedProfile: UserProfile = {
          name: localProfile?.name || CloudStatsService.getCurrentUser()?.displayName || 'User',
          email: localProfile?.email || CloudStatsService.getCurrentUser()?.email || '',
          ...localProfile,
          goals: remoteGoals.goals,
          ...(remoteGoals.aiAssessment ? { aiAssessment: remoteGoals.aiAssessment } : {}),
          lastUpdated: remoteGoals.updatedAt || Date.now()
        };
        this.saveProfile(mergedProfile, { skipRemoteSync: true });
        return {
          goals: remoteGoals.goals,
          aiAssessment: remoteGoals.aiAssessment
        };
      }
    } catch (err) {
      console.warn('[UserService] Remote personal goals resolution notice:', err);
    }

    return { goals: '' };
  }

  static async updateGoals(goals: string): Promise<UserProfile> {
    const trimmedGoals = (goals || '').trim().slice(0, 1500);
    const currentUser = CloudStatsService.getCurrentUser();
    const currentProfile = this.getProfile() || {
      name: currentUser?.displayName || 'User',
      email: currentUser?.email || '',
      goals: '',
      lastUpdated: Date.now()
    };

    let aiAssessment = currentProfile.aiAssessment;
    try {
      const ai = AiService.getClient();
      const prompt = `Based on the user's personal goals for learning a language, create a short, actionable personalization note (under 100 words) highlighting their core themes, topics, real-world scenarios, and vocabulary priorities.
      User's Goals: "${trimmedGoals}"
      
      This note will be used at top priority to ensure 40% of their generated reading and listening modules focus on their personal goal.`;

      const response = await ai.models.generateContent({
        model: AiService.getModelName(),
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      });
      if (response?.text && response.text.trim()) {
        aiAssessment = response.text.trim().slice(0, 1500);
      }
    } catch (aiErr) {
      console.warn('[UserService] Non-fatal AI goal summary notice; persisting raw personal goals directly:', aiErr);
    }

    const updatedProfile: UserProfile = {
      ...currentProfile,
      goals: trimmedGoals,
      ...(aiAssessment ? { aiAssessment } : {}),
      lastUpdated: Date.now()
    };

    // Save locally and persist to top-level database immediately
    this.saveProfile(updatedProfile, { skipRemoteSync: true });
    await Promise.allSettled([
      CloudStatsService.syncPersonalGoals(trimmedGoals, aiAssessment),
      CloudStatsService.syncProfile(updatedProfile)
    ]);

    return updatedProfile;
  }
}
