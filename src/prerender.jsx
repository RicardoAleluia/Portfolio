import { renderToStaticMarkup } from 'react-dom/server';
import { t } from './i18n';
import { profile, sections } from './content';
import { About } from './Info';

// Run by the build alone (vite.config.js): what goes into index.html for those who read the page without opening it,
// search engines first of all. In English, the language the page opens in.
export const SITE = 'https://ricardoaleluia.com/';
export const PHOTO = `${SITE}ricardo-aleluia.webp`;

export const text = () => renderToStaticMarkup(<main className="sr-only"><About /></main>);

/** Who the page is about, in the words search engines share (schema.org). */
export const about = () => {
  const lusora = sections.find(section => section.id === 'lusora').items[0];
  const person = {
    '@type': 'Person',
    '@id': `${SITE}#ricardo`,
    name: profile.knownAs,
    alternateName: profile.fullName,
    givenName: 'Ricardo',
    familyName: 'Aleluia',
    url: SITE,
    image: PHOTO,
    jobTitle: ['Full-Stack Developer', 'Entrepreneur'],
    description: 'Full-stack developer and entrepreneur in Portugal, founder of Lusora. Web, mobile, backend, AI and 3D.',
    email: `mailto:${profile.email}`,
    address: { '@type': 'PostalAddress', addressCountry: 'PT' },
    worksFor: { '@type': 'Organization', name: 'Lusora', url: lusora.link },
    affiliation: { '@type': 'CollegeOrUniversity', name: 'Universidade do Algarve', url: 'https://www.ualg.pt/' },
    knowsLanguage: ['pt', 'en'],
    sameAs: profile.links.map(link => link.href)
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${SITE}#site`, name: profile.knownAs, alternateName: [profile.fullName, 'ricardoaleluia.com'], url: SITE, inLanguage: ['en', 'pt-PT'], publisher: { '@id': person['@id'] } },
      { '@type': 'ProfilePage', '@id': `${SITE}#page`, url: SITE, name: `${profile.knownAs} — ${t(profile.role)}`, isPartOf: { '@id': `${SITE}#site` }, mainEntity: { '@id': person['@id'] } },
      person
    ]
  };
};
