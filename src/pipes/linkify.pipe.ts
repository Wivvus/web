import { Pipe, PipeTransform } from '@angular/core';
import { marked } from 'marked';

marked.use({ gfm: true, breaks: true } as any);

const MD_PATTERN = /^#{1,6}\s|^\s*[-*+]\s|\*\*.+\*\*|\*.+\*|`[^`]+`|\[.+\]\(.+\)|^>\s/m;

/** Turns Markdown or plain text into an HTML string, which Angular sanitises when it is bound to [innerHTML]. */
@Pipe({ name: 'linkify', standalone: true })
export class LinkifyPipe implements PipeTransform {
  transform(text: string): string {
    if (!text) return '';
    let html: string;
    if (MD_PATTERN.test(text)) {
      html = marked.parse(text) as string;
    } else {
      const escaped = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
      html = escaped.replace(
        /(https?:\/\/[^\s]+)/g,
        '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
      );
    }
    return html;
  }
}
