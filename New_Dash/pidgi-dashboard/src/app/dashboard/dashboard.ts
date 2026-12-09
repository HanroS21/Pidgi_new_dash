import { Component, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { Controls } from '../controls/controls';
import { DashboardStore } from '../core/dashboard.store';
import { ThemeToggle } from '../core/theme-toggle';
import { DailyChart } from '../widgets/daily-chart';
import { DayDrawer } from '../widgets/day-drawer';
import { OverageChart } from '../widgets/overage-chart';
import { SummaryCards } from '../widgets/summary-cards';
import { FailureReasons, PackageUsage, RecentMessages, TenantBreakdown } from '../widgets/tables';

@Component({
  selector: 'app-dashboard',
  imports: [
    Controls, ThemeToggle, SummaryCards, DailyChart, DayDrawer,
    TenantBreakdown, PackageUsage, OverageChart, FailureReasons, RecentMessages,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  protected readonly store = inject(DashboardStore);
  protected readonly auth = inject(AuthService);

  /** Chosen tenant's name, or empty when the partner sum is shown. */
  protected get tenantName(): string {
    return this.store.tenantName();
  }

  protected get channelLabel(): string {
    const c = this.store.channel();
    return c === 'all' ? 'All' : c === 'sms' ? 'SMS' : 'WhatsApp';
  }

  protected readonly today = new Date().toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });

  /** "Export PDF": the browser's print dialog offers Save as PDF, using the print styles. */
  protected print(): void {
    this.store.selectedDay.set(null); // keep the drawer out of the printout
    window.print();
  }
}
