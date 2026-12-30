import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { SportRedirectService } from '../../../services/sport-redirect/sport-redirect.service';
import { EVENT_NOUNS, Event, Sport } from '../../../models/event.model';
import { HeaderComponent } from '../../header/header.component';

@Component({
  selector: 'event-review',
  standalone: true,
  imports: [CommonModule, FormsModule, HeaderComponent],
  templateUrl: './eventReview.template.html',
  styleUrl: './eventReview.style.less'
})
export class EventReviewComponent implements OnInit {
  readonly sport: Sport = this.route.snapshot.data['sport'];
  readonly noun = EVENT_NOUNS[this.sport];
  event?: Event;
  isOwner = false;
  myRating = 0;
  myComment = '';
  submitted = false;
  error: string | null = null;
  private destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private authService: AuthService,
    private title: Title,
    private sportRedirect: SportRedirectService
  ) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    // A late response must not change the title of the next page, or navigate away from it.
    this.apiService.getEvent(id, this.sport).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        this.event = event;
        this.title.setTitle(`Rate: ${event.name}`);
        this.isOwner = this.authService.getUser()?.db_id === event.creator_id;
        if (new Date(event.start_time) >= new Date()) {
          this.router.navigate([`/${this.sport}`, id]);
        }
      },
      error: err => {
        if (!this.sportRedirect.redirect(err)) this.router.navigate(['/']);
      }
    });
  }

  setRating(score: number): void {
    this.myRating = score;
  }

  submit(): void {
    if (!this.event || this.myRating === 0) return;
    this.error = null;
    this.apiService.rateEvent(this.event.id, this.myRating, this.myComment, this.sport).subscribe({
      next: () => { this.submitted = true; },
      error: err => { this.error = err.error?.error || 'Failed to submit rating'; }
    });
  }

  goBack(): void {
    this.router.navigate([`/${this.sport}`, this.event?.id]);
  }
}
