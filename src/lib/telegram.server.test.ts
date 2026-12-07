import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTelegramAudioPage } from "./telegram.server";

test("Telegram audio catalog excludes non-audio channel posts", () => {
  const html = `
    <div class="tgme_widget_message_wrap">
      <div class="tgme_widget_message" data-post="pastorenoch_messages/120">
        <time datetime="2026-12-05T10:00:00+00:00"></time>
        <a class="tgme_widget_message_document_wrap" href="/audio">
          <div class="tgme_widget_message_document_icon accent_bg audio"></div>
          <div class="tgme_widget_message_document">
            <div class="tgme_widget_message_document_title accent_color">Morning Prayer.mp3</div>
          </div>
        </a>
        <a class="tgme_widget_message_document_wrap" href="/pdf">
          <div class="tgme_widget_message_document_icon accent_bg"></div>
          <div class="tgme_widget_message_document">
            <div class="tgme_widget_message_document_title accent_color">Study Notes.pdf</div>
          </div>
        </a>
        <div class="tgme_widget_message_text js-message_text">File Size : 4.5 MB</div>
      </div>
    </div>`;

  const posts = parseTelegramAudioPage(html);
  assert.equal(posts.length, 1);
  assert.equal(posts[0]?.title, "Morning Prayer");
  assert.equal(posts[0]?.fileSizeBytes, 4_500_000);
});