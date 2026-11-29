## MODIFIED Requirements

### Requirement: Rules page
The page `/dashboard/children/[childId]/rules` SHALL render `BlockRulesView`, titled "Rules & limits for <name>", which shows each rule with its kind and value and a remove button, a form to block a domain, a form to block a category offering all 9 categories with capitalised labels, up to 4 example sites per category with a link to `/dashboard/categories`, an empty-state message when there are no rules, and a readable message for an error code.

#### Scenario: Rules are listed with remove buttons
File: `apps/web/src/components/block-rules-view.test.ts`
- **WHEN** `BlockRulesView` renders with child name `Minh` and rules `category games` and `domain youtube.com`
- **THEN** the markup contains `Minh`, `games`, `youtube.com` and two remove forms, each carrying its rule id

#### Scenario: Add forms
File: `apps/web/src/components/block-rules-view.test.ts`
- **WHEN** `BlockRulesView` renders
- **THEN** the markup contains a text input for a domain and a `<select>` with exactly the 9 categories as option values and their capitalised names as labels

#### Scenario: Listing failure is not shown as empty
File: `apps/web/src/components/block-rules-view.test.ts`
- **WHEN** `BlockRulesView` renders with error `failed`
- **THEN** the markup contains a message that rules could not be loaded or saved

#### Scenario: Empty state and error message
File: `apps/web/src/components/block-rules-view.test.ts`
- **WHEN** `BlockRulesView` renders with no rules and error `invalid_domain`
- **THEN** the markup contains `No sites blocked` and a message containing `domain`
- **AND** rendering with error `duplicate` shows a message containing `already blocked`

#### Scenario: Example sites per category
File: `apps/web/src/components/block-rules-view.test.ts`
- **WHEN** `BlockRulesView` renders for child `Minh`
- **THEN** the markup contains `Rules & limits for Minh`, the `Games` examples include `roblox.com`, each category lists at most 4 examples, and a link points to `/dashboard/categories`
