'use strict';
/* Back-office form definitions. The admin UI builds its editors from this file,
   so adding a field here (and using it in views/site.ejs) is all it takes to make
   something new editable.

   Field types: text · textarea · toggle · number · image · link · select · strings · list · group */

const EM = 'Tip: wrap words in *asterisks* to show them in orange italics.';
const VIS = { key: 'visible', label: 'Show this section on the website', type: 'toggle' };

module.exports = {
  groups: [
    {
      label: 'Settings',
      sections: [
        {
          key: 'site', label: 'Site identity & SEO', icon: 'globe',
          description: 'Academy name, logos and what search engines show.',
          fields: [
            { key: 'name', label: 'Academy name', type: 'text' },
            { key: 'shortName', label: 'Short name / acronym', type: 'text' },
            { key: 'tagline', label: 'Slogan', type: 'text' },
            { key: 'brandLine1', label: 'Header brand line 1', type: 'text' },
            { key: 'brandLine2', label: 'Header brand line 2', type: 'text' },
            { key: 'headerCtaLabel', label: 'Header button label', type: 'text', help: 'Leave empty to hide the header button.' },
            { key: 'logoFull', label: 'Full logo (intro screen & footer)', type: 'image', help: 'Transparent PNG works best on dark backgrounds.' },
            { key: 'logoMark', label: 'Logo mark (header & browser tab)', type: 'image' },
            { key: 'logoMarkWhite', label: 'White logo mark (rotating seal)', type: 'image' },
            { key: 'seoTitle', label: 'Browser tab / Google title', type: 'text', max: 70 },
            { key: 'seoDescription', label: 'Google description', type: 'textarea', rows: 3, max: 160 },
          ],
        },
        {
          key: 'contact', label: 'Contact details', icon: 'phone',
          description: 'Phone numbers, WhatsApp, email, address and social links used across the whole site.',
          fields: [
            {
              key: 'phones', label: 'Phone numbers', type: 'list', itemLabel: 'Phone', titleKey: 'number',
              help: 'Every number appears in the menu, bootcamp, banner, contact section and footer. WhatsApp-enabled numbers appear in the WhatsApp picker.',
              fields: [
                { key: 'number', label: 'Number', type: 'text', placeholder: '0707 886 5478' },
                { key: 'label', label: 'Label in WhatsApp picker', type: 'text', placeholder: 'Line 1' },
                { key: 'whatsapp', label: 'This number has WhatsApp', type: 'toggle' },
              ],
            },
            { key: 'email', label: 'Email address', type: 'text' },
            { key: 'address', label: 'Address / training kitchen', type: 'textarea', rows: 2 },
            { key: 'mapsUrl', label: 'Google Maps link', type: 'link' },
            { key: 'socialHandle', label: 'Social handle', type: 'text' },
            { key: 'instagram', label: 'Instagram link', type: 'link' },
            { key: 'tiktok', label: 'TikTok link', type: 'link' },
            { key: 'whatsappDefaultMessage', label: 'Default WhatsApp message', type: 'textarea', rows: 2 },
            { key: 'whatsappModalTitle', label: 'WhatsApp picker title', type: 'text' },
            { key: 'whatsappModalText', label: 'WhatsApp picker text', type: 'text' },
          ],
        },
        {
          key: 'nav', label: 'Navigation menu', icon: 'menu', root: 'list',
          description: 'Menu links in the header, mobile menu and footer. Links to hidden sections are hidden automatically.',
          field: {
            key: 'nav', label: 'Menu links', type: 'list', itemLabel: 'Link', titleKey: 'label',
            fields: [
              { key: 'label', label: 'Label', type: 'text' },
              { key: 'href', label: 'Link', type: 'select', allowCustom: true, options: ['#about', '#academics', '#bootcamp', '#gallery', '#admissions', '#founder', '#corporate', '#contact'] },
            ],
          },
        },
      ],
    },
    {
      label: 'Homepage',
      sections: [
        {
          key: 'hero', label: 'Hero (top banner)', icon: 'star',
          description: 'The first thing visitors see.',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Small text above the headline', type: 'text' },
            { key: 'lines', label: 'Headline lines', type: 'strings', help: 'Each entry is one line of the big headline. ' + EM },
            { key: 'lead', label: 'Intro paragraph', type: 'textarea', rows: 3 },
            { key: 'primaryLabel', label: 'Main button label', type: 'text' },
            { key: 'primaryHref', label: 'Main button link', type: 'select', allowCustom: true, options: ['#academics', '#bootcamp', '#admissions', '#contact'] },
            { key: 'secondaryLabel', label: 'Second button label (goes to contact form)', type: 'text' },
            { key: 'sideText', label: 'Vertical side text', type: 'text' },
            { key: 'slides', label: 'Background slideshow images', type: 'strings', itemType: 'image', help: 'Images rotate every 6 seconds. Landscape photos work best.' },
          ],
        },
        {
          key: 'marquee', label: 'Scrolling ribbon', icon: 'ribbon',
          fields: [VIS, { key: 'items', label: 'Ribbon words', type: 'strings' }],
        },
        {
          key: 'statement', label: 'Belief statement', icon: 'quote',
          fields: [VIS, { key: 'eyebrow', label: 'Label', type: 'text' }, { key: 'text', label: 'Statement', type: 'textarea', rows: 4, help: EM }],
        },
        {
          key: 'about', label: 'About CIHA', icon: 'info',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'body', label: 'Paragraphs', type: 'textarea', rows: 6, help: 'Each new line becomes a new paragraph.' },
            { key: 'image1', label: 'Large image', type: 'image' },
            { key: 'image1Alt', label: 'Large image description (for accessibility)', type: 'text' },
            { key: 'image2', label: 'Small image', type: 'image' },
            { key: 'image2Alt', label: 'Small image description', type: 'text' },
            { key: 'badgeText', label: 'Rotating seal text', type: 'text' },
            { key: 'visionTitle', label: 'Vision title', type: 'text' },
            { key: 'vision', label: 'Vision', type: 'textarea', rows: 3 },
            { key: 'missionTitle', label: 'Mission title', type: 'text' },
            { key: 'mission', label: 'Mission', type: 'textarea', rows: 3 },
          ],
        },
        {
          key: 'stats', label: 'Key numbers', icon: 'chart',
          fields: [
            VIS,
            {
              key: 'items', label: 'Numbers', type: 'list', itemLabel: 'Number', titleKey: 'label',
              fields: [
                { key: 'value', label: 'Number', type: 'number' },
                { key: 'suffix', label: 'After the number (e.g. % or +)', type: 'text' },
                { key: 'label', label: 'Label', type: 'text' },
              ],
            },
          ],
        },
        {
          key: 'values', label: 'Core values', icon: 'heart',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'items', label: 'Values', type: 'list', itemLabel: 'Value', titleKey: 'title', fields: [{ key: 'title', label: 'Value', type: 'text' }, { key: 'text', label: 'Description', type: 'textarea', rows: 2 }] },
          ],
        },
        {
          key: 'academics', label: 'Schools & programmes', icon: 'book',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'intro', label: 'Intro', type: 'textarea', rows: 3 },
            {
              key: 'schools', label: 'Schools', type: 'list', itemLabel: 'School', titleKey: 'title',
              help: 'Each school becomes a tab. Fill in cuisines, feature list and/or tags: only the parts with content are shown.',
              fields: [
                { key: 'tabLabel', label: 'Tab label', type: 'text' },
                { key: 'title', label: 'School name', type: 'text' },
                { key: 'intro', label: 'Description', type: 'textarea', rows: 3 },
                { key: 'image', label: 'Image', type: 'image' },
                { key: 'imageAlt', label: 'Image description', type: 'text' },
                { key: 'cuisines', label: 'Cuisines / specialisations (expandable)', type: 'list', itemLabel: 'Cuisine', titleKey: 'name', fields: [{ key: 'name', label: 'Name', type: 'text' }, { key: 'items', label: 'Topics', type: 'strings' }] },
                { key: 'features', label: 'Areas of study', type: 'list', itemLabel: 'Area', titleKey: 'title', fields: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'text', label: 'Description', type: 'textarea', rows: 2 }] },
                { key: 'chips', label: 'Topic tags', type: 'strings' },
              ],
            },
          ],
        },
        {
          key: 'bootcamp', label: 'Bootcamp / featured course', icon: 'fire',
          fields: [
            VIS,
            { key: 'badge', label: 'Status badge', type: 'text', placeholder: 'Now enrolling · Limited kitchen slots' },
            { key: 'title', label: 'Title', type: 'textarea', rows: 3, help: 'Each new line is a new line of the title. ' + EM },
            { key: 'tagline', label: 'Tagline', type: 'text' },
            { key: 'priceLabel', label: 'Price label', type: 'text' },
            { key: 'price', label: 'Price', type: 'text', help: 'Leave empty to hide the price badge.' },
            { key: 'priceNote', label: 'Price note', type: 'text' },
            { key: 'lead', label: 'Description', type: 'textarea', rows: 4, help: 'Words in *asterisks* are shown in bold orange.' },
            { key: 'modules', label: 'Modules', type: 'list', itemLabel: 'Module', titleKey: 'title', fields: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'text', label: 'Description', type: 'textarea', rows: 2 }, { key: 'image', label: 'Image', type: 'image' }] },
            { key: 'perks', label: 'Highlights', type: 'list', itemLabel: 'Highlight', titleKey: 'title', fields: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'text', label: 'Text', type: 'text' }] },
            { key: 'venueLabel', label: 'Venue label', type: 'text', help: 'The address itself comes from Contact details.' },
            { key: 'ctaLabel', label: 'Button label', type: 'text' },
            { key: 'whatsappMessage', label: 'Pre-written WhatsApp message', type: 'textarea', rows: 2 },
          ],
        },
        {
          key: 'gallery', label: 'Kitchen gallery', icon: 'image',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            {
              key: 'items', label: 'Photos', type: 'list', itemLabel: 'Photo', titleKey: 'caption',
              fields: [
                { key: 'image', label: 'Image', type: 'image' },
                { key: 'caption', label: 'Caption', type: 'text' },
                { key: 'alt', label: 'Image description', type: 'text' },
                { key: 'shape', label: 'Shape', type: 'select', options: ['normal', 'tall', 'wide'] },
              ],
            },
          ],
        },
        {
          key: 'why', label: 'Why choose CIHA', icon: 'check',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'intro', label: 'Intro', type: 'textarea', rows: 3 },
            { key: 'items', label: 'Reasons', type: 'list', itemLabel: 'Reason', titleKey: 'title', fields: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'text', label: 'Text', type: 'textarea', rows: 2 }] },
          ],
        },
        {
          key: 'admissions', label: 'Admissions', icon: 'door',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'whoTitle', label: '"Who can apply" title', type: 'text' },
            { key: 'who', label: 'Who can apply', type: 'strings' },
            { key: 'formatsTitle', label: 'Learning formats title', type: 'text' },
            { key: 'formats', label: 'Learning formats', type: 'strings' },
            { key: 'note', label: 'Note', type: 'text' },
            { key: 'steps', label: 'Admission steps', type: 'list', itemLabel: 'Step', titleKey: 'title', fields: [{ key: 'title', label: 'Step', type: 'text' }, { key: 'text', label: 'Description', type: 'text' }] },
          ],
        },
        {
          key: 'founder', label: "Founder's message", icon: 'user',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'image', label: 'Portrait', type: 'image' },
            { key: 'imageAlt', label: 'Portrait description', type: 'text' },
            { key: 'name', label: 'Name', type: 'text' },
            { key: 'role', label: 'Title / role', type: 'text' },
            { key: 'quote', label: 'Pull quote', type: 'textarea', rows: 3, help: EM },
            { key: 'body', label: 'Message', type: 'textarea', rows: 8, help: 'Each new line becomes a new paragraph.' },
            { key: 'signature', label: 'Signature (handwritten style)', type: 'text' },
            { key: 'signatureCaption', label: 'Signature caption', type: 'text' },
          ],
        },
        {
          key: 'community', label: 'Faculty & students', icon: 'users',
          fields: [
            VIS,
            { key: 'facultyEyebrow', label: 'Faculty label', type: 'text' },
            { key: 'facultyTitle', label: 'Faculty heading', type: 'text' },
            { key: 'facultyText', label: 'Faculty text', type: 'textarea', rows: 3 },
            { key: 'facultyItems', label: 'Faculty roles', type: 'strings' },
            { key: 'studentsEyebrow', label: 'Students label', type: 'text' },
            { key: 'studentsTitle', label: 'Students heading', type: 'text' },
            { key: 'studentsText', label: 'Students text', type: 'textarea', rows: 3 },
            { key: 'studentsItems', label: 'Student services', type: 'strings' },
          ],
        },
        {
          key: 'corporate', label: 'Corporate & partnerships', icon: 'briefcase',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'intro', label: 'Intro', type: 'textarea', rows: 3 },
            { key: 'image', label: 'Image', type: 'image' },
            { key: 'imageAlt', label: 'Image description', type: 'text' },
            { key: 'ctaLabel', label: 'Button label', type: 'text' },
            { key: 'ctaInterest', label: 'Contact form option selected by the button', type: 'text', help: 'Must match one of the options in Contact section → Enquiry options.' },
            { key: 'services', label: 'Services', type: 'strings' },
            { key: 'partnersLabel', label: 'Partners label', type: 'text' },
            { key: 'partners', label: 'Partner types', type: 'strings' },
          ],
        },
        {
          key: 'hub', label: 'News, research & events', icon: 'news',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
            { key: 'featureTag', label: 'Featured story tag', type: 'text' },
            { key: 'featureTitle', label: 'Featured story title', type: 'text', help: 'Leave empty to hide the featured story.' },
            { key: 'featureText', label: 'Featured story text', type: 'textarea', rows: 2 },
            { key: 'featureImage', label: 'Featured story image', type: 'image' },
            { key: 'featureLink', label: 'Featured story link', type: 'link' },
            { key: 'featureLinkLabel', label: 'Featured story link label', type: 'text' },
            { key: 'cards', label: 'Other cards', type: 'list', itemLabel: 'Card', titleKey: 'title', fields: [{ key: 'tag', label: 'Tag', type: 'text' }, { key: 'title', label: 'Title', type: 'text' }, { key: 'text', label: 'Text', type: 'textarea', rows: 2 }] },
          ],
        },
        {
          key: 'band', label: 'Call-to-action banner', icon: 'megaphone',
          fields: [
            VIS,
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'image', label: 'Background image', type: 'image' },
            { key: 'primaryLabel', label: 'Main button label', type: 'text' },
            { key: 'whatsappLabel', label: 'WhatsApp button label', type: 'text' },
            { key: 'phonesIntro', label: 'Text before phone numbers', type: 'text' },
          ],
        },
        {
          key: 'contactSection', label: 'Contact section & form', icon: 'mail',
          description: 'Phone numbers, email and address are edited in Contact details.',
          fields: [
            VIS,
            { key: 'eyebrow', label: 'Label', type: 'text' },
            { key: 'title', label: 'Heading', type: 'text', help: EM },
            { key: 'formTitle', label: 'Form title', type: 'text' },
            { key: 'formSub', label: 'Form subtitle', type: 'text' },
            { key: 'interests', label: 'Enquiry options', type: 'strings', help: 'The first option is pre-selected by "Apply" buttons.' },
          ],
        },
        {
          key: 'footer', label: 'Footer', icon: 'footer',
          fields: [
            { key: 'bigText', label: 'Large outline text', type: 'text' },
            { key: 'about', label: 'About text', type: 'textarea', rows: 3 },
            { key: 'policiesTitle', label: 'Policies heading', type: 'text' },
            { key: 'policies', label: 'Policy documents', type: 'strings' },
            { key: 'policiesNote', label: 'Policies note', type: 'text' },
            { key: 'copyright', label: 'Copyright line (year is added automatically)', type: 'text' },
          ],
        },
      ],
    },
  ],
};
