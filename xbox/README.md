# Getting Late to the Gallows onto Xbox on PC

The end point is a **playtest**: a private build your testers install from the Xbox app on Windows. It needs no certification and no Store page.

You can do all of it from a Mac. The one step that needs Windows, packing the game, runs on a Windows machine that GitHub lends you.

| Step | Where it happens |
| --- | --- |
| Create the game, make and publish the playtest | Xbox CLI, on your Mac |
| Pack the game | GitHub, with the "Xbox package" job in this repository |
| Upload the package | Partner Center, in your browser |
| Play it | A tester's Windows PC. The Xbox app's playtests don't run on a Mac |

## Before you start

You need a Partner Center account set up for Xbox games. New accounts start at the [Xbox Partner Dashboard](https://developer.microsoft.com/games/partner/dashboard): register your studio, sign the NDA they email you (up to three business days if they check your details, then up to a day to process), then choose Enroll. It wants a personal Microsoft account, not a company one, and asks for a legally registered business name.

## Steps

**1. Install the Xbox CLI and sign in.** `seller list` shows your seller ID, and saving it means later commands use it.

```bash
brew install xbox/tap/cli
xbox auth login
xbox seller list
xbox context set seller-id <SELLER_ID>
```

**2. Create the game.** PC only, so no Xbox game program is needed. **A game cannot be deleted once it is created**, so settle the name first. Nobody has checked yet whether "Late to the Gallows" is free to use.

If you belong to more than one seller, pick the right one in Partner Center before you run this: a known bug makes `xbox game` commands ignore `--seller-id`.

```bash
xbox game create --name "Late to the Gallows" --supported-device desktop --seller-id <SELLER_ID>
```

Then save its title ID, which the package and playtest commands need.

```bash
xbox game list
xbox context set title-id <TITLE_ID>
```

**3. Fill in the IDs.** This prints nearly everything `MicrosoftGame.config` needs:

```bash
xbox game get --output json
```

| In the config | From the output |
| --- | --- |
| `Identity Name` (the whole value) | `packageIdentityName` |
| `Identity Publisher` (the whole value) | `packageIdentityPublisher` |
| `StoreId` | `storeId` |
| `TitleId` | `xboxTitleId` |
| `MSAAppId` | `msaAppId` |
| `PublisherDisplayName` | Not in the output. Copy it from Game setup, Identity, in Partner Center |

Commit the change. These IDs name the game and are not passwords, but in a public repository anyone can read them.

**4. Fill in the age rating questionnaire** on the game's Age ratings page in Partner Center. A playtest cannot be published without it. The game has cartoon gunplay, a hanging theme and drinking in the background. Check that it went through:

```bash
xbox age-rating get
```

**5. Pack the game.** On GitHub, open **Actions**, choose **Xbox package**, then **Run workflow**. Read the [GDK licence](https://www.nuget.org/packages/Microsoft.GDK.Core/2610.0.9661/License) and tick the box if you accept it: the packing tool belongs to Microsoft and the terms are between you and them.

When it finishes, download **xbox-package** from the bottom of the run's page and unzip it. `windows-check.png` is a picture of the game running on Windows. In a public repository, any signed-in GitHub user can download this file too. It is deleted after seven days.

**6. Upload it.** In Partner Center, open the game's **Packages** page, choose **View & Edit** on the main branch, then **Upload package**, and drag in the `.msixvc` file, the `.ekb` file and the Submission Validator `.xml` file. Repeat this until `PLAYTEST` says `Ready`, then note the package ID:

```bash
xbox package list
```

**7. Make the playtest.** `testers.txt` is one email address per line. Git ignores that file, so the addresses stay on your Mac.

```bash
xbox audience create --name "Gallows testers" --player-title "Late to the Gallows" --members-file testers.txt --seller-id <SELLER_ID>
xbox playtest create --title-id <TITLE_ID> --name "First ride" --start <YYYY-MM-DD> --duration 2w --pc-package-id <PACKAGE_ID> --audience-id <AUDIENCE_ID> --seller-id <SELLER_ID>
xbox playtest publish "First ride" --title-id <TITLE_ID>
```

The last command prints a link to send your testers.

## Sending an update

Raise `Version` in `MicrosoftGame.config`, then repeat steps 5 and 6.

## What has been tried

| Piece | State |
| --- | --- |
| Desktop window (`desktop/main.cjs`) | On Linux: title, flight and saves work. On Windows: starts and shows the title screen. Not yet run on a Mac |
| Windows build (`desktop/build.mjs`) | Works on Linux and Windows. Every push builds it, starts it and checks that the title screen appears |
| `MicrosoftGame.config` | Fits Microsoft's published schema once real IDs are in. Three text-pattern rules could not be checked |
| Packing | Not tried. It needs real IDs and your yes to the GDK licence |
| Upload and playtest | Not tried. They need your Partner Center account |

## Worth knowing

- The CLI is a technical preview and most of the playtest commands are marked experimental, so options may change.
- The CLI sends usage data. Set `XBOX_TELEMETRY_OPTOUT=1` to stop it.
- The game uses no Xbox services: no sign-in, achievements or cloud saves. Those are optional for a playtest.
- Consoles are a different job. This build is a web game in a Windows window, and a console version would need a new engine and an Xbox program such as ID@Xbox.

## Where this came from

- https://docs.xbox.com/home/onboarding
- https://docs.xbox.com/tools/xbox-cli/getting-started
- https://docs.xbox.com/tools/xbox-cli/first-playtest
- https://docs.xbox.com/tools/xbox-cli/known-issues
- https://docs.xbox.com/tools/xbox-cli/commands/game
- https://docs.xbox.com/build/core-features/common/packaging/overviews/packaging-getting-started-for-PC-msixvc2
- https://docs.xbox.com/publishing/game-publishing/concepts/game-package-management
- https://docs.xbox.com/reference/system/microsoftgameconfig/microsoftgameconfig-schema
- https://www.nuget.org/packages/Microsoft.GDK.Core/2610.0.9661
