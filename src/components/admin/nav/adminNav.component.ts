import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Links the parts of the admin panel. */
@Component({
  selector: 'admin-nav',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './adminNav.template.html',
  styleUrl: './adminNav.style.less'
})
export class AdminNavComponent {
  /** The part that the page belongs to. */
  @Input({ required: true }) current!: 'events' | 'users';
}
