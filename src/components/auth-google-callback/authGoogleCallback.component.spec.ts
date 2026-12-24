import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../services/authentication/auth.service';
import { AuthGoogleCallbackComponent } from './authGoogleCallback.component';

describe('AuthGoogleCallbackComponent', () => {
  let auth: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;

  const open = (params: Record<string, string>): void => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap(params) } } });
    TestBed.createComponent(AuthGoogleCallbackComponent).detectChanges();
  };

  beforeEach(() => {
    auth = jasmine.createSpyObj('AuthService', ['finishGoogleLogin', 'loginWithGoogleCode', 'handleGoogleAuthResponse', 'returnAddress']);
    auth.returnAddress.and.callFake(url => url);
    auth.finishGoogleLogin.withArgs('ours').and.returnValue('/run/7?attend=true');
    auth.finishGoogleLogin.withArgs(null).and.returnValue(null).withArgs('theirs').and.returnValue(null);
    auth.loginWithGoogleCode.and.returnValue(of({ token: 't', user: { id: 3 } }));
    router = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']);
    TestBed.configureTestingModule({
      imports: [AuthGoogleCallbackComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
  });

  it('logs in and returns to where the sign-in started', () => {
    open({ code: 'c', state: 'ours' });
    expect(auth.loginWithGoogleCode).toHaveBeenCalledOnceWith('c', `${window.location.origin}/auth/google/callback`);
    expect(auth.handleGoogleAuthResponse).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/run/7?attend=true', { replaceUrl: true });
  });

  for (const params of [{ code: 'c' }, { code: 'c', state: 'theirs' }, { code: 'c', state: 'theirs', returnUrl: '/run/9?attend=true' }]) {
    it(`does not use the code without the right state: ${JSON.stringify(params)}`, () => {
      open(params as Record<string, string>);
      expect(auth.loginWithGoogleCode).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/login'], { queryParams: { message: 'Please sign in again.' }, replaceUrl: true });
    });
  }

  it('keeps the return address when the person cancels', () => {
    open({ error: 'access_denied', state: 'ours' });
    expect(auth.loginWithGoogleCode).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/login'], { queryParams: { returnUrl: '/run/7?attend=true' }, replaceUrl: true });
  });

  it('keeps the return address when the sign-in fails', () => {
    jasmine.clock().install();
    auth.loginWithGoogleCode.and.returnValue(throwError(() => ({ status: 503 })));
    open({ code: 'c', state: 'ours' });
    jasmine.clock().tick(3000);
    jasmine.clock().uninstall();
    expect(auth.handleGoogleAuthResponse).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/login'], { queryParams: { returnUrl: '/run/7?attend=true' }, replaceUrl: true });
  });
});
