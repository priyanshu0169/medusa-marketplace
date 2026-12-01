# product-images Specification

## Purpose
Deterministic placeholder images for products without photos: how they are generated safely, uploaded once through Medusa's File module and reused.

## Requirements

### Requirement: Deterministic generated images
The image generator SHALL turn a key, a title and a category name into an SVG whose bytes depend only on those inputs. Colours and pattern SHALL be derived from a hash of the key. Text SHALL be XML-escaped. The SVG SHALL contain no script, external reference or event attribute.

#### Scenario: Same input, same image
- **WHEN** the generator runs twice with key "nx-laptop-014", title "Asus Vivobook 15" and category "Laptops"
- **THEN** both outputs are byte-identical

#### Scenario: Escaped title
- **WHEN** the title is `Tom & Jerry <Deluxe>`
- **THEN** the SVG contains `Tom &amp; Jerry &lt;Deluxe&gt;` and no raw `<Deluxe>` element

### Requirement: Uploaded once and reused
Generated images SHALL be uploaded through Medusa's File module and recorded by key with the stored file's id and URL. Requesting an image for a known key SHALL return the stored URL without another upload. Products SHALL use the URL as thumbnail and first image.

#### Scenario: Reuse by key
- **WHEN** the seed runs twice
- **THEN** each image key has exactly one upload and one record, and the products keep the same thumbnail URL

#### Scenario: Image served
- **WHEN** a client fetches a seeded product's thumbnail URL
- **THEN** the response is 200 with content type `image/svg+xml`
