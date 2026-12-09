import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '../core/api.service';
import { authInterceptor } from './auth.http';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    sessionStorage.clear();
    sessionStorage.setItem('pidgi_token', 'token-123');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });
  afterEach(() => ctrl.verify());

  it('sends the token to the API', () => {
    http.get(`${API}/partners`).subscribe();
    const req = ctrl.expectOne(`${API}/partners`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-123');
    req.flush([]);
  });

  it('a 401 marks the session expired and clears the token, without leaving the page', () => {
    expect(auth.expired()).toBe(false);
    http.get(`${API}/summary`).subscribe({ error: () => undefined });
    ctrl.expectOne(`${API}/summary`).flush({ error: 'Not signed in.' }, { status: 401, statusText: 'Unauthorized' });
    expect(auth.expired()).toBe(true);
    expect(auth.isLoggedIn()).toBe(false);
    expect(sessionStorage.getItem('pidgi_token')).toBeNull();
  });

  it('a wrong password at login is not treated as an expired session', () => {
    http.post(`${API}/login`, {}).subscribe({ error: () => undefined });
    ctrl.expectOne(`${API}/login`).flush({ error: 'Incorrect' }, { status: 401, statusText: 'Unauthorized' });
    expect(auth.expired()).toBe(false);
  });

  it('a 400 or a network failure does not expire the session', () => {
    http.get(`${API}/summary`).subscribe({ error: () => undefined });
    ctrl.expectOne(`${API}/summary`).flush({ error: 'bad' }, { status: 400, statusText: 'Bad Request' });
    http.get(`${API}/daily`).subscribe({ error: () => undefined });
    ctrl.expectOne(`${API}/daily`).error(new ProgressEvent('error'));
    expect(auth.expired()).toBe(false);
    expect(auth.isLoggedIn()).toBe(true);
  });
});
