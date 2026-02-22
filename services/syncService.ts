import { ref, set } from 'firebase/database';
import { database } from './firebase';
import { storageService } from "./storageService";

export type SyncMode = 'lite' | 'full';

/**
 * Service to handle data synchronization with external systems like Google Sheets and Firebase.
 */
export const syncService = {
  /**
   * Optimized Firebase Sync Method
   * Uses parallel writes and structured paths for better performance.
   */
  syncWithRemoteHub: async () => {
    try {
      console.log('🔄 جاري المزامنة السريعة...');
      
      const reports = storageService.getReports?.() || [];
      const audits = storageService.getAudits?.() || [];
      const visitors = storageService.getVisitors?.() || [];
      const lastSync = new Date().toISOString();

      // Parallelize writes to different nodes for better performance
      await Promise.all([
        set(ref(database, 'sync/reports'), reports.slice(0, 100)), // Limit to last 100 for speed
        set(ref(database, 'sync/audits'), audits.slice(0, 100)),
        set(ref(database, 'sync/visitors'), visitors.slice(0, 100)),
        set(ref(database, 'sync/metadata'), {
          lastSync,
          totalReports: reports.length,
          totalAudits: audits.length,
          totalVisitors: visitors.length,
          appVersion: '3.0.0-optimized'
        })
      ]);

      console.log('✅ تمت المزامنة السريعة بنجاح');
      
      const now = new Date().toLocaleString();
      storageService.set('mdro_last_global_sync_v2', now);
      
      return { success: true, lastSync: now };
    } catch (error) {
      console.error('❌ فشلت المزامنة:', error);
      return { success: false };
    }
  },

  /**
   * Sends data to Google Sheets via a Google Apps Script Web App.
   */
  sendToGoogleSheets: async (data: any): Promise<boolean> => {
    const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwblKaA9zUgRNr4X52ZQXnirbs0M6E7fsXfMrf7-NjQOdNi-HmItxW9RQxS5MxV9M8/exec";
    
    try {
      const payload = {
        ...data,
        timestamp: data.timestamp || new Date().toLocaleString('en-GB'),
        checkedItems: Array.isArray(data.checkedItems) ? data.checkedItems.join(', ') : data.checkedItems,
      };

      await fetch(GOOGLE_SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: {
          "Content-Type": "text/plain",
        },
        body: JSON.stringify(payload),
      });
      
      return true;
    } catch (error) {
      console.error("Sync Service Error:", error);
      return false;
    }
  },

  /**
   * Pushes data to the central sync server.
   */
  pushToServer: async (id: string, mode: SyncMode): Promise<boolean> => {
    try {
      const reports = storageService.getReports();
      const audits = storageService.getAudits();
      const visitors = storageService.getVisitors();
      
      let dataToSync: any = { audits, visitors };
      
      if (mode === 'full') {
        dataToSync.reports = reports;
      } else {
        dataToSync.reports = reports.map(r => ({ ...r, fileData: undefined }));
      }

      const response = await fetch("/api/sync/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, data: dataToSync }),
      });

      return response.ok;
    } catch (error) {
      console.error("Push Error:", error);
      return false;
    }
  },

  /**
   * Pulls data from the central sync server and merges it.
   */
  pullFromServer: async (id: string): Promise<{ success: boolean; message: string; count?: any }> => {
    try {
      const response = await fetch(`/api/sync/pull/${id}`);
      if (!response.ok) {
        return { success: false, message: "Sync record not found on server." };
      }

      const { data: remoteData } = await response.json();
      
      if (!remoteData.audits && !remoteData.reports && !remoteData.visitors) {
        return { success: false, message: "Invalid data format from server." };
      }

      const localAudits = storageService.getAudits();
      const newAudits = [...localAudits];
      remoteData.audits?.forEach((ra: any) => {
        if (!newAudits.find(la => la.id === ra.id)) {
          newAudits.push(ra);
        }
      });
      storageService.set('mdro_audits_v2', newAudits);

      const localVisitors = storageService.getVisitors();
      const newVisitors = [...localVisitors];
      remoteData.visitors?.forEach((rv: any) => {
        if (!newVisitors.find(lv => lv.id === rv.id)) {
          newVisitors.push(rv);
        }
      });
      storageService.set('mdro_visitors_v2', newVisitors);

      const localReports = storageService.getReports();
      const newReports = [...localReports];
      let mergedReportsCount = 0;
      if (remoteData.reports) {
        for (const rr of remoteData.reports) {
          if (!newReports.find(lr => lr.id === rr.id)) {
            newReports.push(rr);
            mergedReportsCount++;
          }
        }
      }
      storageService.set('mdro_reports_v2', newReports);

      return { 
        success: true, 
        message: "Data pulled and merged successfully.", 
        count: { reports: mergedReportsCount } 
      };
    } catch (e) {
      console.error("Pull Error:", e);
      return { success: false, message: "Failed to pull data from server." };
    }
  },

  /**
   * Generates a sync token (base64 encoded JSON) for manual transfer.
   */
  generateSyncToken: async (mode: SyncMode): Promise<string> => {
    const reports = storageService.getReports();
    const audits = storageService.getAudits();
    const visitors = storageService.getVisitors();
    
    let dataToSync: any = { audits, visitors };
    
    if (mode === 'full') {
      dataToSync.reports = reports;
    } else {
      dataToSync.reports = reports.map(r => ({ ...r, fileData: undefined }));
    }

    const json = JSON.stringify(dataToSync);
    return btoa(unescape(encodeURIComponent(json)));
  },

  /**
   * Merges a sync token into the local state.
   */
  mergeState: async (token: string): Promise<{ success: boolean; message: string; count?: any }> => {
    try {
      const json = decodeURIComponent(escape(atob(token)));
      const remoteData = JSON.parse(json);
      
      if (!remoteData.audits && !remoteData.reports && !remoteData.visitors) {
        return { success: false, message: "Invalid sync token format." };
      }

      const localAudits = storageService.getAudits();
      const newAudits = [...localAudits];
      remoteData.audits?.forEach((ra: any) => {
        if (!newAudits.find(la => la.id === ra.id)) {
          newAudits.push(ra);
        }
      });
      storageService.set('mdro_audits_v2', newAudits);

      const localVisitors = storageService.getVisitors();
      const newVisitors = [...localVisitors];
      remoteData.visitors?.forEach((rv: any) => {
        if (!newVisitors.find(lv => lv.id === rv.id)) {
          newVisitors.push(rv);
        }
      });
      storageService.set('mdro_visitors_v2', newVisitors);

      const localReports = storageService.getReports();
      const newReports = [...localReports];
      let mergedReportsCount = 0;
      if (remoteData.reports) {
        for (const rr of remoteData.reports) {
          if (!newReports.find(lr => lr.id === rr.id)) {
            newReports.push(rr);
            mergedReportsCount++;
          }
        }
      }
      storageService.set('mdro_reports_v2', newReports);

      return { 
        success: true, 
        message: "Data merged successfully.", 
        count: { reports: mergedReportsCount } 
      };
    } catch (e) {
      console.error("Merge Error:", e);
      return { success: false, message: "Failed to parse sync token." };
    }
  }
};

export default syncService;
