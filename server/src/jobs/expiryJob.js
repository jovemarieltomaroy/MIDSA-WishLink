import cron from 'node-cron';
import { releaseExpiredReservations, sendUpcomingDeadlineReminders } from '../services/wishService.js';
import { releaseExpiredSharedReservations, sendSharedDeadlineReminders } from '../services/sharedReservationService.js';

export function startExpiryJob() {
  cron.schedule('*/10 * * * *', async () => {
    try {
      const count = await releaseExpiredReservations();
      if (count) console.log(`Reopened ${count} expired wish reservation(s).`);
      await sendUpcomingDeadlineReminders();
      await releaseExpiredSharedReservations();
      await sendSharedDeadlineReminders();
    } catch (error) {
      console.error('Reservation expiry job failed:', error.message);
    }
  });
}
