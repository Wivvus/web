import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'create-event-button',
  standalone: true,
  imports: [RouterLink],
  templateUrl: "./createEventButton.template.html",
  styleUrl: "./createEventButton.style.less"
})
export class CreateEventButtonComponent {}
