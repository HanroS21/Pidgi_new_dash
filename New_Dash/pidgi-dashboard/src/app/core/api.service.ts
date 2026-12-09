import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  BreakdownRow, ChannelSummary, DailyPoint, FailureRow, MessageRow, Overage, Partner, Tenant, UsageRow,
} from './models';

export const API = 'http://localhost:3001/api';

export interface Filters {
  partner: string;
  tenant: string | null;
  channel: 'sms' | 'whatsapp' | null;
  from: string;
  to: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  partners(): Observable<Partner[]> {
    return this.http.get<Partner[]>(`${API}/partners`);
  }

  tenants(partner: string): Observable<Tenant[]> {
    return this.http.get<Tenant[]>(`${API}/tenants`, { params: { partner } });
  }

  summary(f: Filters): Observable<ChannelSummary[]> {
    return this.http.get<ChannelSummary[]>(`${API}/summary`, { params: this.params(f) });
  }

  daily(f: Filters) { return this.http.get<DailyPoint[]>(`${API}/daily`, { params: this.params(f) }); }
  breakdown(f: Filters) { return this.http.get<BreakdownRow[]>(`${API}/breakdown`, { params: this.params(f) }); }
  overage(f: Filters) { return this.http.get<Overage>(`${API}/overage`, { params: this.params(f) }); }
  usage(f: Filters) { return this.http.get<UsageRow[]>(`${API}/usage`, { params: this.params(f) }); }
  failures(f: Filters) { return this.http.get<FailureRow[]>(`${API}/failures`, { params: this.params(f) }); }
  messages(f: Filters) { return this.http.get<MessageRow[]>(`${API}/messages`, { params: this.params(f) }); }

  private params(f: Filters): HttpParams {
    let p = new HttpParams().set('partner', f.partner).set('from', f.from).set('to', f.to);
    if (f.tenant) p = p.set('tenant', f.tenant);
    if (f.channel) p = p.set('channel', f.channel);
    return p;
  }
}
