import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HeaderComponent } from './header.component';
import { AuthService } from '../../services/authentication/auth.service';

describe('HeaderComponent', () => {
  it('opens the login page without the return address of an earlier login', () => {
    const auth = { isAuthenticated: () => false };
    const router = jasmine.createSpyObj('Router', ['navigate']);
    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [{ provide: AuthService, useValue: auth }, { provide: Router, useValue: router }],
    });
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.btn-login').click();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/login']);
  });
});
