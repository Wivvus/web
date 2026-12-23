import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LinkifyPipe } from './linkify.pipe';

@Component({
  standalone: true,
  imports: [LinkifyPipe],
  template: '<div [innerHTML]="text | linkify"></div>',
})
class HostComponent {
  text = '';
}

describe('LinkifyPipe', () => {
  const render = (text: string): HTMLElement => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.text = text;
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('div');
  };

  it('renders nothing for an empty description', () => {
    expect(render('').innerHTML).toBe('');
  });

  describe('Markdown', () => {
    const formats: [string, string, string, string][] = [
      ['headings', '## Route', 'h2', 'Route'],
      ['bold', 'Bring **water**', 'strong', 'water'],
      ['italics', 'An *easy* run', 'em', 'easy'],
      ['bulleted lists', '- one\n- two', 'ul > li', 'one'],
      ['numbered lists', '**Plan**\n\n1. one\n2. two', 'ol > li', 'one'],
      ['quotes', '> See you there', 'blockquote', 'See you there'],
      ['inline code', 'Use `code` here', 'code', 'code'],
      ['code blocks', '# Code\n\n```\nblock\n```', 'pre > code', 'block'],
      ['tables', '**Pace**\n\n| a | b |\n|---|---|\n| 1 | 2 |', 'td', '1'],
    ];

    formats.forEach(([name, text, selector, expected]) => {
      it(`keeps ${name}`, () => {
        expect(render(text).querySelector(selector)?.textContent?.trim()).toBe(expected);
      });
    });

    it('keeps web and email links', () => {
      const links = render('[site](https://example.com/a?b=1&c=2) and [mail](mailto:run@example.com)').querySelectorAll('a');
      expect(Array.from(links, a => a.getAttribute('href')))
        .toEqual(['https://example.com/a?b=1&c=2', 'mailto:run@example.com']);
    });

    it('keeps line breaks', () => {
      expect(render('**one**\ntwo').querySelectorAll('br').length).toBe(1);
    });
  });

  describe('plain text', () => {
    it('keeps line breaks', () => {
      expect(render('one\ntwo').textContent).toBe('one\ntwo');
    });

    it('links URLs in a new tab', () => {
      const link = render('Route: https://example.com/a?b=1&c=2').querySelector('a')!;
      expect(link.textContent).toBe('https://example.com/a?b=1&c=2');
      expect(link.getAttribute('href')).toBe('https://example.com/a?b=1&c=2');
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });

    it('shows HTML as text', () => {
      const el = render('Bring <b>water</b>');
      expect(el.children.length).toBe(0);
      expect(el.textContent).toBe('Bring <b>water</b>');
    });
  });

  describe('HTML inside Markdown', () => {
    it('drops script elements', () => {
      const el = render('**Hello**\n\n<script>window.name</script>');
      expect(el.querySelector('strong')?.textContent).toBe('Hello');
      expect(el.querySelector('script')).toBeNull();
      expect(el.textContent).not.toContain('window.name');
    });

    it('drops event-handler attributes', () => {
      const el = render('**Hello** <b onclick="void 0">there</b>');
      expect(el.querySelector('b')?.textContent).toBe('there');
      expect(el.querySelector('[onclick]')).toBeNull();
    });

    it('disables javascript: links', () => {
      const links = render('[one](javascript:void(0)) <a href="javascript:void(0)">two</a>').querySelectorAll('a');
      expect(Array.from(links, a => a.textContent)).toEqual(['one', 'two']);
      links.forEach(a => expect(a.getAttribute('href')).toMatch(/^unsafe:/));
    });
  });
});
