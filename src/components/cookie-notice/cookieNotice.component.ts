import { Component, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CookieChoiceService } from '../../services/cookie-choice/cookie-choice.service';

@Component({
  selector: 'app-cookie-notice',
  standalone: true,
  // Screen readers announce the notice when it appears, without moving the focus.
  host: { 'aria-live': 'polite' },
  imports: [CommonModule, RouterLink],
  templateUrl: './cookieNotice.template.html',
  styleUrl: './cookieNotice.style.less'
})
export class CookieNoticeComponent {
  /** The server doesn't know the choice, and search engines shouldn't read the notice. */
  isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  constructor(public cookieChoice: CookieChoiceService) {}
}
