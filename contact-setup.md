# GitHub Pages contact form

The Pages build is static. In the owner’s Formspree dashboard, verify the intended Gmail address, select it as the form’s email notification destination, and keep spam filtering enabled. Confirm the notification is enabled and that any custom rules route to that address. Copy the public form endpoint from Integration. Only this URL belongs in the portfolio.

Set data-formspree-endpoint on the message-form element in index.html to the exact HTTPS form ID URL. Leave data-same-origin false for GitHub Pages. A separately configured host running functions/api/contact.ts can opt into that handler with data-same-origin true and an empty Formspree endpoint.

After owner approval, publish the reviewed commit through the existing GitHub Pages process. From a phone, open the published Pages address, select Contact and send a uniquely identifiable test note. Verify the matching submission in the owner’s Formspree dashboard and receipt in the intended Gmail inbox, including Spam if needed. The browser acknowledgement only confirms provider acceptance. Check the reply address on the received email.

[Formspree AJAX](https://help.formspree.io/articles/building-your-form/submit-forms-with-javascript-ajax/) · [Spam filtering](https://help.formspree.io/articles/building-your-form/honeypot-spam-filtering) · [Notification routing](https://help.formspree.io/articles/advanced-features/form-rules/)
