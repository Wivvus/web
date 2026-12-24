import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HeaderComponent } from '../header/header.component';
import { CookieChoiceService } from '../../services/cookie-choice/cookie-choice.service';
import { SeoService } from '../../services/seo/seo.service';

@Component({
  selector: 'app-cookies',
  standalone: true,
  imports: [CommonModule, HeaderComponent],
  templateUrl: './cookies.template.html',
  styleUrl: './cookies.style.less'
})
export class CookiesComponent implements OnInit {
  /** The server doesn't know the choice. */
  isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  constructor(public cookieChoice: CookieChoiceService, private seo: SeoService) {}

  ngOnInit(): void {
    this.seo.setPage('Cookies', 'The cookies and other items that Wivvus stores in your browser, and how to turn statistics on or off.', '/cookies');
  }
}
