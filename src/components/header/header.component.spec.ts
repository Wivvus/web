import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HeaderComponent } from './header.component';
import { AuthService } from '../../services/authentication/auth.service';

describe('HeaderComponent', () => {
  it('forgets the return address of an abandoned login', () => {
    const auth = { isAuthenticated: () => false, redirectAfterLogin: '/run/7?attend=true' };
    const router = jasmine.createSpyObj('Router', ['navigate']);
    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [{ provide: AuthService, useValue: auth }, { provide: Router, useValue: router }],
    });
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.btn-login').click();
    expect(auth.redirectAfterLogin).toBe('/');
    expect(router.navigate).toHaveBeenCalledOnceWith(['/login']);
  });
});
